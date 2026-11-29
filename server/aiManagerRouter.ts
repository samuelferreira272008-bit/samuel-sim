import { Router, type NextFunction, type Request, type Response } from "express";
import type { Content, Part } from "@google/genai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { GEMINI_COPILOT_MODEL, getGeminiClient, hasGeminiApiKey } from "./geminiClient.ts";
import {
  attachImageToEntity,
  executePlatformTool,
  getAllowedToolDefinitions,
  hasScope,
  setEntityPublishState,
  type ExecutionPolicy,
} from "./platformTools.ts";
import { generatePosterWithGemini } from "./posterEngine.ts";
import {
  generateAgentTokenSecret,
  getServiceRoleKey,
  verifyAdminFromHeader,
  verifyAgentFromHeader,
} from "./supabaseAdmin.ts";
import {
  HttpError,
  type ExecutedActionRecord,
  type PosterAspectRatio,
  type PosterStyle,
  type PosterTheme,
  type PublishingMode,
} from "./types.ts";

export const aiManagerRouter = Router();

const DEFAULT_SCOPES = [
  "blog:read",
  "blog:write",
  "repo:write",
  "products:write",
  "businesses:write",
  "posters:write",
  "operations:read",
  "publish:write",
];

interface LoadedAiSettings {
  id?: string;
  enabled: boolean;
  instructions: string;
  publishingMode: PublishingMode;
  brandVoice: string;
  allowedScopes: string[];
  migrationPending: boolean;
}

async function loadAiSettings(dbClient: SupabaseClient): Promise<LoadedAiSettings> {
  const fullRes = await dbClient
    .from("ai_settings")
    .select("id,enabled,instructions,publishing_mode,brand_voice,allowed_scopes")
    .limit(1)
    .maybeSingle();

  if (!fullRes.error && fullRes.data) {
    const row = fullRes.data as Record<string, unknown>;
    const scopes = Array.isArray(row.allowed_scopes)
      ? row.allowed_scopes.map((s) => String(s))
      : DEFAULT_SCOPES;
    return {
      id: row.id ? String(row.id) : undefined,
      enabled: row.enabled !== false,
      instructions: String(row.instructions ?? ""),
      publishingMode: row.publishing_mode === "auto_publish" ? "auto_publish" : "draft",
      brandVoice: String(
        row.brand_voice ??
          "Direto, em 1.ª pessoa (Samuel Simão), prático e sem rodeios, em português acessível.",
      ),
      allowedScopes: scopes.length > 0 ? scopes : DEFAULT_SCOPES,
      migrationPending: false,
    };
  }

  const baseRes = await dbClient
    .from("ai_settings")
    .select("id,enabled,instructions")
    .limit(1)
    .maybeSingle();

  const row = (baseRes.data ?? {}) as Record<string, unknown>;
  return {
    id: row.id ? String(row.id) : undefined,
    enabled: row.enabled !== false,
    instructions: String(row.instructions ?? ""),
    publishingMode: "draft",
    brandVoice:
      "Direto, em 1.ª pessoa (Samuel Simão), prático e sem rodeios, em português acessível.",
    allowedScopes: DEFAULT_SCOPES,
    migrationPending: Boolean(fullRes.error),
  };
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const msg = (error.message ?? "").toLowerCase();
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table")
  );
}

function handleRouteError(err: unknown, res: Response) {
  if (err instanceof HttpError) {
    return res.status(err.statusCode).json({ error: err.message, details: err.details });
  }
  if (err instanceof z.ZodError) {
    return res.status(400).json({
      error: "Dados de entrada inválidos.",
      details: err.flatten(),
    });
  }
  const message = err instanceof Error ? err.message : "Erro interno no Gestor IA.";
  return res.status(500).json({ error: message });
}

// Security headers on all API routes
aiManagerRouter.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  next();
});

// 1. Health & configuration status (Admin only)
aiManagerRouter.get("/ai-manager/status", async (req, res) => {
  try {
    const { dbClient } = await verifyAdminFromHeader(req.headers.authorization);
    const settings = await loadAiSettings(dbClient);

    const [keysCheck, logsCheck] = await Promise.all([
      dbClient.from("ai_agent_keys").select("id", { count: "exact", head: true }),
      dbClient.from("ai_action_logs").select("id", { count: "exact", head: true }),
    ]);

    const migrationPending =
      settings.migrationPending ||
      isMissingTableError(keysCheck.error) ||
      isMissingTableError(logsCheck.error);

    res.json({
      geminiConfigured: hasGeminiApiKey(),
      copilotModel: GEMINI_COPILOT_MODEL,
      externalAgentsReady: Boolean(getServiceRoleKey()) && !isMissingTableError(keysCheck.error),
      serviceRoleConfigured: Boolean(getServiceRoleKey()),
      migrationPending,
      settings,
    });
  } catch (err) {
    handleRouteError(err, res);
  }
});

// 2. Copilot multi-turn autonomous command endpoint (Admin only)
const CopilotBodySchema = z.object({
  message: z.string().trim().min(1).max(6000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "model"]),
        text: z.string().max(6000),
      }),
    )
    .max(12)
    .optional(),
  overridePublishingMode: z.enum(["draft", "auto_publish"]).optional(),
});

aiManagerRouter.post("/ai-manager/copilot", async (req, res) => {
  try {
    const { user, dbClient } = await verifyAdminFromHeader(req.headers.authorization);
    const input = CopilotBodySchema.parse(req.body);
    const settings = await loadAiSettings(dbClient);

    if (!settings.enabled) {
      throw new HttpError(403, "O assistente IA encontra-se desativado nas definições.");
    }

    const effectivePublishingMode = input.overridePublishingMode ?? settings.publishingMode;
    const policy: ExecutionPolicy = {
      actorType: "copilot",
      actorLabel: `Admin Copiloto (${user.email ?? user.id})`,
      actorUserId: user.id,
      publishingMode: effectivePublishingMode,
      canPublishDirectly: true,
      allowedScopes: ["*"],
    };

    const allowedTools = getAllowedToolDefinitions(DEFAULT_SCOPES);
    const functionDeclarations = allowedTools.map((t) => t.declaration);

    const systemInstruction = [
      `És o Gestor Autónomo da plataforma pessoal e de negócios de Samuel Simão.`,
      `Tom e voz obrigatórios: ${settings.brandVoice}`,
      settings.instructions ? `Instruções adicionais do dono: ${settings.instructions}` : "",
      `Política atual de publicação: "${effectivePublishingMode}".`,
      effectivePublishingMode === "draft"
        ? `Quando criares artigos, apps, projetos, produtos ou empresas, guarda como RASCUNHO por padrão (publish: false), exceto quando o administrador pedir explicitamente para publicar já.`
        : `O modo automático está ativo: podes publicar diretamente quando o pedido indicar lançamento imediato, mantendo qualidade editorial e SEO.`,
      `Sempre que o administrador pedir para criar um poster ou um artigo com capa, usa generate_poster ou define generate_cover: true.`,
      `Nunca inventes UUIDs, métricas, slugs existentes ou links externos. Consulta list_categories, list_recent_items ou get_operational_summary sempre que precisares de contexto real.`,
      `No final da execução, responde em português claro com um resumo objetivo do que foi criado/atualizado, o estado (Rascunho ou Publicado) e os próximos passos sugeridos.`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const ai = getGeminiClient();

    const contents: Content[] = [
      ...(input.history ?? []).map((turn) => ({
        role: turn.role,
        parts: [{ text: turn.text }],
      })),
      {
        role: "user",
        parts: [{ text: input.message }],
      },
    ];

    const executedActions: ExecutedActionRecord[] = [];
    let totalTokensUsed = 0;
    let finalText = "";

    for (let step = 0; step < 6; step += 1) {
      const response = await ai.models.generateContent({
        model: GEMINI_COPILOT_MODEL,
        contents,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations }],
        },
      });

      totalTokensUsed += Number(response.usageMetadata?.totalTokenCount ?? 0);

      const functionCalls = response.functionCalls;
      const modelContent = response.candidates?.[0]?.content;

      if (!functionCalls || functionCalls.length === 0) {
        finalText = (response.text ?? "").trim();
        break;
      }

      if (modelContent) {
        contents.push(modelContent);
      }

      const functionResponseParts: Part[] = [];
      for (const call of functionCalls) {
        const toolName = call.name ?? "";
        const args = (call.args ?? {}) as Record<string, unknown>;
        try {
          const { result, actionRecord } = await executePlatformTool(
            toolName,
            args,
            dbClient,
            policy,
          );
          if (actionRecord) {
            executedActions.push(actionRecord);
          }
          functionResponseParts.push({
            functionResponse: {
              id: call.id,
              name: toolName,
              response: { result },
            },
          });
        } catch (toolError) {
          const errMessage =
            toolError instanceof Error ? toolError.message : "Erro ao executar ferramenta.";
          functionResponseParts.push({
            functionResponse: {
              id: call.id,
              name: toolName,
              response: { error: errMessage },
            },
          });
        }
      }

      contents.push({
        role: "user",
        parts: functionResponseParts,
      });
    }

    if (!finalText) {
      finalText =
        executedActions.length > 0
          ? "Ações concluídas com sucesso na plataforma."
          : "Não obtive resposta textual do modelo. Tenta reformular o comando.";
    }

    try {
      await dbClient.from("ai_usage_events").insert({
        user_id: user.id,
        event_type: "admin_copilot",
        model: GEMINI_COPILOT_MODEL,
        tokens_used: totalTokensUsed,
      });
    } catch {
      // Non-fatal telemetry logging
    }

    res.json({
      reply: finalText,
      actions: executedActions,
      model: GEMINI_COPILOT_MODEL,
      tokensUsed: totalTokensUsed,
      publishingMode: effectivePublishingMode,
    });
  } catch (err) {
    handleRouteError(err, res);
  }
});

// 3. Dedicated Visual Poster Studio endpoint (Admin only)
const PosterEndpointSchema = z.object({
  prompt: z.string().trim().min(3).max(1000),
  title: z.string().trim().max(120).optional(),
  subtitle: z.string().trim().max(220).optional(),
  badge: z.string().trim().max(60).optional(),
  aspectRatio: z.enum(["16:9", "3:4", "1:1"]).optional(),
  style: z.enum(["editorial_mono", "studio_product", "tech_isometric", "brand_accent"]).optional(),
  theme: z.enum(["dark", "light"]).optional(),
  attachToType: z.enum(["post", "product", "repo", "business"]).optional(),
  attachToId: z.string().uuid().optional(),
});

aiManagerRouter.post("/ai-manager/poster", async (req, res) => {
  try {
    const { user, dbClient } = await verifyAdminFromHeader(req.headers.authorization);
    const input = PosterEndpointSchema.parse(req.body);

    const poster = await generatePosterWithGemini(
      {
        prompt: input.prompt,
        title: input.title,
        subtitle: input.subtitle,
        badge: input.badge,
        aspectRatio: input.aspectRatio as PosterAspectRatio | undefined,
        style: input.style as PosterStyle | undefined,
        theme: input.theme as PosterTheme | undefined,
      },
      dbClient,
    );

    if (input.attachToType && input.attachToId) {
      await attachImageToEntity(dbClient, input.attachToType, input.attachToId, poster.imageUrl);
    }

    try {
      await dbClient.from("ai_action_logs").insert({
        actor_type: "copilot",
        actor_label: `Estúdio de Posters (${user.email ?? user.id})`,
        actor_user_id: user.id,
        tool_name: "generate_poster",
        entity_type: input.attachToType ?? "poster",
        entity_id: input.attachToId ?? poster.storagePath,
        status: "executed",
        summary: input.attachToId
          ? `Poster "${poster.spec.headline}" aplicado a ${input.attachToType}.`
          : `Poster editorial "${poster.spec.headline}" criado no Estúdio.`,
        input_payload: {
          prompt: input.prompt,
          aspectRatio: poster.aspectRatio,
          style: poster.style,
        },
        result_payload: {
          imageUrl: poster.imageUrl,
          bucket: poster.bucket,
          storagePath: poster.storagePath,
        },
      });
    } catch {
      // Non-fatal if migration pending
    }

    res.json(poster);
  } catch (err) {
    handleRouteError(err, res);
  }
});

// 4. Attach an existing generated poster URL to a target entity (Admin only)
const AttachPosterSchema = z.object({
  entityType: z.enum(["post", "product", "repo", "business"]),
  entityId: z.string().uuid(),
  imageUrl: z.string().min(10).max(200_000),
});

aiManagerRouter.post("/ai-manager/poster/attach", async (req, res) => {
  try {
    const { dbClient } = await verifyAdminFromHeader(req.headers.authorization);
    const input = AttachPosterSchema.parse(req.body);
    if (
      !input.imageUrl.startsWith("https://") &&
      !input.imageUrl.startsWith("http://") &&
      !input.imageUrl.startsWith("data:image/svg+xml")
    ) {
      throw new HttpError(400, "URL de imagem inválido.");
    }
    await attachImageToEntity(dbClient, input.entityType, input.entityId, input.imageUrl);
    res.json({ ok: true });
  } catch (err) {
    handleRouteError(err, res);
  }
});

// 5. Quick publish / unpublish toggle for drafts (Admin only)
const QuickPublishSchema = z.object({
  entityType: z.enum(["post", "repo", "product", "business"]),
  entityId: z.string().uuid(),
  publish: z.boolean(),
  logId: z.string().uuid().optional(),
});

aiManagerRouter.post("/ai-manager/publish", async (req, res) => {
  try {
    const { user, dbClient } = await verifyAdminFromHeader(req.headers.authorization);
    const input = QuickPublishSchema.parse(req.body);

    await setEntityPublishState(dbClient, input.entityType, input.entityId, input.publish);

    try {
      if (input.logId) {
        await dbClient
          .from("ai_action_logs")
          .update({ status: input.publish ? "published" : "draft" })
          .eq("id", input.logId);
      } else {
        await dbClient.from("ai_action_logs").insert({
          actor_type: "copilot",
          actor_label: `Aprovação Rápida (${user.email ?? user.id})`,
          actor_user_id: user.id,
          tool_name: "publish_entity",
          entity_type: input.entityType,
          entity_id: input.entityId,
          status: input.publish ? "published" : "draft",
          summary: `${input.entityType} (${input.entityId}) marcado como ${input.publish ? "publicado" : "rascunho"}.`,
        });
      }
    } catch {
      // Non-fatal if migration pending
    }

    res.json({ ok: true, published: input.publish });
  } catch (err) {
    handleRouteError(err, res);
  }
});

// 6. Action logs & attachable targets list (Admin only)
aiManagerRouter.get("/ai-manager/logs", async (req, res) => {
  try {
    const { dbClient } = await verifyAdminFromHeader(req.headers.authorization);
    const limit = Math.min(100, Math.max(10, Number(req.query.limit ?? 40)));

    const { data, error } = await dbClient
      .from("ai_action_logs")
      .select(
        "id,actor_type,actor_label,tool_name,entity_type,entity_id,status,summary,input_payload,result_payload,created_at",
      )
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      if (isMissingTableError(error)) {
        return res.json({ logs: [], migrationPending: true });
      }
      throw new HttpError(500, error.message);
    }

    res.json({ logs: data ?? [], migrationPending: false });
  } catch (err) {
    handleRouteError(err, res);
  }
});

aiManagerRouter.get("/ai-manager/targets", async (req, res) => {
  try {
    const { dbClient } = await verifyAdminFromHeader(req.headers.authorization);
    const [postsRes, repoRes, productsRes, bizRes] = await Promise.all([
      dbClient
        .from("posts")
        .select("id,title,slug,published,cover_image,created_at")
        .order("created_at", { ascending: false })
        .limit(20),
      dbClient
        .from("content_items")
        .select("id,type,title,status,thumbnail_url,created_at")
        .order("created_at", { ascending: false })
        .limit(20),
      dbClient
        .from("products")
        .select("id,name,price,currency,is_active,image_url,created_at")
        .order("created_at", { ascending: false })
        .limit(20),
      dbClient
        .from("businesses")
        .select("id,name,slug,is_published,cover_url,created_at")
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    res.json({
      posts: postsRes.data ?? [],
      repo: repoRes.data ?? [],
      products: productsRes.data ?? [],
      businesses: bizRes.data ?? [],
    });
  } catch (err) {
    handleRouteError(err, res);
  }
});

// 7. Scoped External Agent Key management (Admin only)
aiManagerRouter.get("/ai-manager/tokens", async (req, res) => {
  try {
    const { dbClient } = await verifyAdminFromHeader(req.headers.authorization);
    const { data, error } = await dbClient
      .from("ai_agent_keys")
      .select("id,name,token_prefix,scopes,can_publish_directly,last_used_at,expires_at,revoked_at,created_at")
      .order("created_at", { ascending: false });

    if (error) {
      if (isMissingTableError(error)) {
        return res.json({ tokens: [], migrationPending: true });
      }
      throw new HttpError(500, error.message);
    }

    res.json({ tokens: data ?? [], migrationPending: false });
  } catch (err) {
    handleRouteError(err, res);
  }
});

const CreateTokenSchema = z.object({
  name: z.string().trim().min(2).max(80),
  scopes: z.array(z.string().trim().min(2).max(40)).min(1).max(12),
  canPublishDirectly: z.boolean().default(false),
  expiresInDays: z.number().int().min(1).max(365).optional(),
});

aiManagerRouter.post("/ai-manager/tokens", async (req, res) => {
  try {
    const { user, dbClient } = await verifyAdminFromHeader(req.headers.authorization);
    const input = CreateTokenSchema.parse(req.body);

    const { rawToken, tokenPrefix, tokenHash } = generateAgentTokenSecret();
    const expiresAt = input.expiresInDays
      ? new Date(Date.now() + input.expiresInDays * 86_400_000).toISOString()
      : null;

    const { data, error } = await dbClient
      .from("ai_agent_keys")
      .insert({
        name: input.name,
        token_prefix: tokenPrefix,
        token_hash: tokenHash,
        scopes: input.scopes,
        can_publish_directly: input.canPublishDirectly,
        created_by: user.id,
        expires_at: expiresAt,
      })
      .select("id,name,token_prefix,scopes,can_publish_directly,expires_at,created_at")
      .single();

    if (error) {
      if (isMissingTableError(error)) {
        throw new HttpError(
          400,
          "A tabela ai_agent_keys ainda não existe no Supabase. Aplica primeiro a migração SQL.",
        );
      }
      throw new HttpError(400, error.message);
    }

    res.status(201).json({
      token: data,
      rawSecret: rawToken,
    });
  } catch (err) {
    handleRouteError(err, res);
  }
});

aiManagerRouter.post("/ai-manager/tokens/:id/revoke", async (req, res) => {
  try {
    const { dbClient } = await verifyAdminFromHeader(req.headers.authorization);
    const tokenId = z.string().uuid().parse(req.params.id);

    const { error } = await dbClient
      .from("ai_agent_keys")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", tokenId);

    if (error) throw new HttpError(400, error.message);
    res.json({ ok: true });
  } catch (err) {
    handleRouteError(err, res);
  }
});

// 8. External REST API Gateway for external agents (Bearer ss_agent_...)
const ExternalRestExecuteSchema = z.object({
  tool: z.string().trim().min(2).max(80),
  args: z.record(z.unknown()).default({}),
});

aiManagerRouter.post("/ai-manager/external/execute", async (req, res) => {
  try {
    const { keyRecord, dbClient } = await verifyAgentFromHeader(req.headers.authorization);
    const input = ExternalRestExecuteSchema.parse(req.body);
    const settings = await loadAiSettings(dbClient);

    const policy: ExecutionPolicy = {
      actorType: "rest_api",
      actorLabel: `REST Agent (${keyRecord.name})`,
      actorUserId: keyRecord.created_by,
      agentKeyId: keyRecord.id,
      publishingMode: keyRecord.can_publish_directly ? settings.publishingMode : "draft",
      canPublishDirectly: keyRecord.can_publish_directly,
      allowedScopes: keyRecord.scopes,
    };

    const { result } = await executePlatformTool(input.tool, input.args, dbClient, policy);
    res.json({ ok: true, tool: input.tool, result });
  } catch (err) {
    handleRouteError(err, res);
  }
});

// 9. Standard MCP JSON-RPC 2.0 Server Endpoint (/api/mcp)
const McpRpcRequestSchema = z.object({
  jsonrpc: z.literal("2.0").optional(),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string().trim().min(1),
  params: z.record(z.unknown()).optional(),
});

aiManagerRouter.get("/mcp", (_req, res) => {
  res.json({
    name: "samuel-simao-platform-mcp",
    version: "1.0.0",
    protocol: "MCP JSON-RPC 2.0 over HTTP",
    authentication: "Authorization: Bearer ss_agent_...",
    toolsCount: getAllowedToolDefinitions(DEFAULT_SCOPES).length,
  });
});

aiManagerRouter.post("/mcp", async (req, res) => {
  let rpcId: string | number | null = null;
  try {
    const rpc = McpRpcRequestSchema.parse(req.body);
    rpcId = rpc.id ?? null;

    if (rpc.method === "initialize") {
      return res.json({
        jsonrpc: "2.0",
        id: rpcId,
        result: {
          protocolVersion: "2024-11-05",
          serverInfo: {
            name: "samuel-simao-platform-mcp",
            version: "1.0.0",
          },
          capabilities: {
            tools: {},
          },
        },
      });
    }

    if (rpc.method === "notifications/initialized" || rpc.method === "ping") {
      return res.json({ jsonrpc: "2.0", id: rpcId, result: {} });
    }

    const { keyRecord, dbClient } = await verifyAgentFromHeader(req.headers.authorization);
    const settings = await loadAiSettings(dbClient);

    if (rpc.method === "tools/list") {
      const allowed = getAllowedToolDefinitions(keyRecord.scopes);
      return res.json({
        jsonrpc: "2.0",
        id: rpcId,
        result: {
          tools: allowed.map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.mcpInputSchema,
          })),
        },
      });
    }

    if (rpc.method === "tools/call") {
      const callParams = z
        .object({
          name: z.string().trim().min(1),
          arguments: z.record(z.unknown()).default({}),
        })
        .parse(rpc.params ?? {});

      const toolDef = getAllowedToolDefinitions(DEFAULT_SCOPES).find(
        (t) => t.name === callParams.name,
      );
      if (!toolDef) {
        return res.status(200).json({
          jsonrpc: "2.0",
          id: rpcId,
          error: { code: -32601, message: `Ferramenta não encontrada: ${callParams.name}` },
        });
      }

      if (!hasScope(keyRecord.scopes, toolDef.requiredScope)) {
        return res.status(200).json({
          jsonrpc: "2.0",
          id: rpcId,
          error: {
            code: -32003,
            message: `Escopo insuficiente (${toolDef.requiredScope}) neste token MCP.`,
          },
        });
      }

      const policy: ExecutionPolicy = {
        actorType: "mcp",
        actorLabel: `MCP Agent (${keyRecord.name})`,
        actorUserId: keyRecord.created_by,
        agentKeyId: keyRecord.id,
        publishingMode: keyRecord.can_publish_directly ? settings.publishingMode : "draft",
        canPublishDirectly: keyRecord.can_publish_directly,
        allowedScopes: keyRecord.scopes,
      };

      const { result } = await executePlatformTool(
        callParams.name,
        callParams.arguments,
        dbClient,
        policy,
      );

      return res.json({
        jsonrpc: "2.0",
        id: rpcId,
        result: {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2),
            },
          ],
        },
      });
    }

    return res.status(200).json({
      jsonrpc: "2.0",
      id: rpcId,
      error: { code: -32601, message: `Método MCP não suportado: ${rpc.method}` },
    });
  } catch (err) {
    const statusCode = err instanceof HttpError ? err.statusCode : 400;
    const message = err instanceof Error ? err.message : "Erro no servidor MCP.";
    if (statusCode === 401 || statusCode === 403 || statusCode === 503) {
      return res.status(statusCode).json({
        jsonrpc: "2.0",
        id: rpcId,
        error: { code: -32001, message },
      });
    }
    return res.status(200).json({
      jsonrpc: "2.0",
      id: rpcId,
      error: { code: -32602, message },
    });
  }
});
