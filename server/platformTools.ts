import { Type, type FunctionDeclaration } from "@google/genai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { generatePosterWithGemini } from "./posterEngine.ts";
import {
  HttpError,
  type ActorType,
  type EntityType,
  type ExecutedActionRecord,
  type PosterAspectRatio,
  type PosterStyle,
  type PosterTheme,
  type PublishingMode,
} from "./types.ts";

export interface ExecutionPolicy {
  actorType: ActorType;
  actorLabel: string;
  actorUserId: string;
  agentKeyId?: string;
  publishingMode: PublishingMode;
  canPublishDirectly: boolean;
  allowedScopes: string[];
}

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

export function assertSafeHttpUrl(rawUrl: string | undefined | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new HttpError(400, `URL inválida: ${trimmed}`);
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new HttpError(400, "Apenas URLs HTTP/HTTPS são permitidas.");
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "::1" ||
    host === "[::1]" ||
    host === "0.0.0.0" ||
    host.endsWith(".local") ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    throw new HttpError(400, "URL privada ou local não permitida.");
  }

  return parsed.toString();
}

export function hasScope(allowedScopes: string[], requiredScope: string): boolean {
  if (allowedScopes.includes("*")) return true;
  if (allowedScopes.includes(requiredScope)) return true;
  const [domain] = requiredScope.split(":");
  return allowedScopes.includes(domain) || allowedScopes.includes(`${domain}:*`);
}

function resolvePublishFlag(
  explicitPublish: boolean | undefined,
  policy: ExecutionPolicy,
): boolean {
  if (!policy.canPublishDirectly) {
    return false;
  }
  if (typeof explicitPublish === "boolean") {
    return explicitPublish;
  }
  return policy.publishingMode === "auto_publish";
}

async function logAction(
  dbClient: SupabaseClient,
  policy: ExecutionPolicy,
  entry: {
    toolName: string;
    entityType: EntityType;
    entityId?: string;
    status: "draft" | "published" | "executed" | "failed" | "discarded";
    summary: string;
    inputPayload?: Record<string, unknown>;
    resultPayload?: Record<string, unknown>;
  },
): Promise<string | undefined> {
  try {
    const { data, error } = await dbClient
      .from("ai_action_logs")
      .insert({
        actor_type: policy.actorType,
        actor_label: policy.actorLabel,
        actor_user_id: policy.actorUserId,
        agent_key_id: policy.agentKeyId ?? null,
        tool_name: entry.toolName,
        entity_type: entry.entityType,
        entity_id: entry.entityId ?? null,
        status: entry.status,
        summary: entry.summary,
        input_payload: entry.inputPayload ?? {},
        result_payload: entry.resultPayload ?? {},
      })
      .select("id")
      .single();

    if (!error && data?.id) {
      return String(data.id);
    }
  } catch {
    // Graceful degradation if ai_action_logs table migration is pending
  }
  return undefined;
}

export interface ToolDefinitionEntry {
  name: string;
  requiredScope: string;
  description: string;
  declaration: FunctionDeclaration;
  mcpInputSchema: Record<string, unknown>;
}

export const PLATFORM_TOOL_REGISTRY: ToolDefinitionEntry[] = [
  {
    name: "list_categories",
    requiredScope: "blog:read",
    description: "Lista todas as categorias disponíveis para artigos do blog.",
    declaration: {
      name: "list_categories",
      description: "Lista todas as categorias disponíveis para artigos do blog (id, name, slug).",
      parameters: {
        type: Type.OBJECT,
        properties: {},
      },
    },
    mcpInputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "list_recent_items",
    requiredScope: "operations:read",
    description: "Lista itens recentes (posts, apps/projetos/ferramentas/lab, produtos, empresas), incluindo rascunhos.",
    declaration: {
      name: "list_recent_items",
      description: "Lista os registos recentes em posts, repositórios, produtos e empresas, incluindo rascunhos.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          limit: {
            type: Type.INTEGER,
            description: "Número máximo por secção (1 a 15, padrão 6).",
          },
        },
      },
    },
    mcpInputSchema: {
      type: "object",
      properties: {
        limit: { type: "integer", minimum: 1, maximum: 15 },
      },
    },
  },
  {
    name: "get_operational_summary",
    requiredScope: "operations:read",
    description: "Obtém resumo operacional em tempo real: totais de conteúdo, loja, mensagens por ler, pagamentos pendentes e métricas.",
    declaration: {
      name: "get_operational_summary",
      description: "Obtém resumo operacional com métricas reais de blog, apps, produtos, encomendas pendentes e contactos por ler.",
      parameters: {
        type: Type.OBJECT,
        properties: {},
      },
    },
    mcpInputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "create_or_update_post",
    requiredScope: "blog:write",
    description: "Cria ou atualiza um artigo de blog com Markdown, metadados SEO e opção de gerar poster de capa automático.",
    declaration: {
      name: "create_or_update_post",
      description:
        "Cria ou atualiza um artigo na tabela posts em 1.ª pessoa. Pode gerar poster visual de capa automaticamente e respeita a política de rascunho/publicação.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: "UUID existente para atualizar (opcional)." },
          title: { type: Type.STRING, description: "Título do artigo." },
          slug: { type: Type.STRING, description: "Slug URL-friendly (gerado do título se omitido)." },
          excerpt: { type: Type.STRING, description: "Resumo curto (140-220 caracteres)." },
          content: { type: Type.STRING, description: "Conteúdo completo em Markdown estruturado." },
          category_slug_or_id: {
            type: Type.STRING,
            description: "ID ou slug da categoria (ex: tecnologia, negocios, educacao, vida-pessoal).",
          },
          access_level: {
            type: Type.STRING,
            description: "Nível de acesso: public, restricted ou premium.",
          },
          seo_title: { type: Type.STRING, description: "Título otimizado para SEO (até 60 caracteres)." },
          seo_description: { type: Type.STRING, description: "Meta descrição SEO (120-158 caracteres)." },
          cover_image: { type: Type.STRING, description: "URL HTTPS de capa (opcional)." },
          generate_cover: {
            type: Type.BOOLEAN,
            description: "Se true, gera automaticamente um poster editorial 16:9 e associa à capa.",
          },
          cover_style: {
            type: Type.STRING,
            description: "Estilo do poster: editorial_mono, studio_product, tech_isometric ou brand_accent.",
          },
          publish: {
            type: Type.BOOLEAN,
            description: "Opcional: true para publicar imediatamente (quando permitido), false para rascunho.",
          },
        },
        required: ["title", "content"],
      },
    },
    mcpInputSchema: {
      type: "object",
      required: ["title", "content"],
      properties: {
        id: { type: "string" },
        title: { type: "string" },
        slug: { type: "string" },
        excerpt: { type: "string" },
        content: { type: "string" },
        category_slug_or_id: { type: "string" },
        access_level: { type: "string", enum: ["public", "restricted", "premium"] },
        seo_title: { type: "string" },
        seo_description: { type: "string" },
        cover_image: { type: "string" },
        generate_cover: { type: "boolean" },
        cover_style: { type: "string", enum: ["editorial_mono", "studio_product", "tech_isometric", "brand_accent"] },
        publish: { type: "boolean" },
      },
    },
  },
  {
    name: "create_or_update_repo_item",
    requiredScope: "repo:write",
    description: "Cria ou atualiza uma App, Projeto, Ferramenta, Conteúdo ou Experiência Lab na plataforma.",
    declaration: {
      name: "create_or_update_repo_item",
      description:
        "Cria ou atualiza um registo em content_items (app, project, tool, lab ou content) com opção de gerar poster/miniatura.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: "UUID existente para atualizar (opcional)." },
          type: {
            type: Type.STRING,
            description: "Tipo exato: app, project, tool, lab ou content.",
          },
          title: { type: Type.STRING, description: "Nome da app, projeto ou ferramenta." },
          description: { type: Type.STRING, description: "Descrição curta para cards e SEO." },
          body: { type: Type.STRING, description: "Documentação ou detalhes em Markdown." },
          content_url: { type: Type.STRING, description: "URL principal HTTPS (site, demo ou repositório)." },
          download_url: { type: Type.STRING, description: "URL de download HTTPS (opcional)." },
          platforms: { type: Type.STRING, description: "Plataformas suportadas (ex: Web, Android, iOS, CLI)." },
          version: { type: Type.STRING, description: "Versão atual (ex: 1.0.0)." },
          price: { type: Type.NUMBER, description: "Preço numérico (0 se gratuito)." },
          is_premium: { type: Type.BOOLEAN, description: "Se requer acesso premium." },
          thumbnail_url: { type: Type.STRING, description: "URL de imagem miniatura (opcional)." },
          generate_cover: {
            type: Type.BOOLEAN,
            description: "Se true, gera automaticamente um poster visual 16:9 para a miniatura.",
          },
          publish: {
            type: Type.BOOLEAN,
            description: "Se true publica ('published'), se false guarda como rascunho ('draft').",
          },
        },
        required: ["type", "title", "description"],
      },
    },
    mcpInputSchema: {
      type: "object",
      required: ["type", "title", "description"],
      properties: {
        id: { type: "string" },
        type: { type: "string", enum: ["app", "project", "tool", "lab", "content"] },
        title: { type: "string" },
        description: { type: "string" },
        body: { type: "string" },
        content_url: { type: "string" },
        download_url: { type: "string" },
        platforms: { type: "string" },
        version: { type: "string" },
        price: { type: "number" },
        is_premium: { type: "boolean" },
        thumbnail_url: { type: "string" },
        generate_cover: { type: "boolean" },
        publish: { type: "boolean" },
      },
    },
  },
  {
    name: "create_or_update_product",
    requiredScope: "products:write",
    description: "Cria ou atualiza um produto digital, curso, template ou ebook na loja /produtos.",
    declaration: {
      name: "create_or_update_product",
      description:
        "Cria ou atualiza um produto na loja (tabela products) em AOA/USD com suporte a Multicaixa, BAI Direto e PayPal.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: "UUID do produto existente (opcional)." },
          name: { type: Type.STRING, description: "Nome comercial do produto." },
          description: { type: Type.STRING, description: "Descrição persuasiva e clara do produto." },
          price: { type: Type.NUMBER, description: "Preço principal (ex: 15000)." },
          currency: { type: Type.STRING, description: "Moeda: AOA ou USD (padrão AOA)." },
          usd_price: { type: Type.NUMBER, description: "Equivalente opcional em USD para PayPal." },
          type: { type: Type.STRING, description: "Tipo: digital, course, template ou ebook." },
          delivery_note: { type: Type.STRING, description: "Nota sobre entrega após confirmação." },
          checkout_url: { type: Type.STRING, description: "Link externo de checkout (opcional)." },
          whatsapp_url: { type: Type.STRING, description: "Contacto ou link WhatsApp (padrão +244955142515)." },
          image_url: { type: Type.STRING, description: "URL da imagem de capa (opcional)." },
          generate_cover: {
            type: Type.BOOLEAN,
            description: "Se true, gera automaticamente um poster quadrado 1:1 para o produto.",
          },
          publish: {
            type: Type.BOOLEAN,
            description: "Se true ativa na loja imediatamente; se false cria inativo (rascunho).",
          },
        },
        required: ["name", "description", "price"],
      },
    },
    mcpInputSchema: {
      type: "object",
      required: ["name", "description", "price"],
      properties: {
        id: { type: "string" },
        name: { type: "string" },
        description: { type: "string" },
        price: { type: "number" },
        currency: { type: "string" },
        usd_price: { type: "number" },
        type: { type: "string", enum: ["digital", "course", "template", "ebook"] },
        delivery_note: { type: "string" },
        checkout_url: { type: "string" },
        whatsapp_url: { type: "string" },
        image_url: { type: "string" },
        generate_cover: { type: "boolean" },
        publish: { type: "boolean" },
      },
    },
  },
  {
    name: "create_or_update_business",
    requiredScope: "businesses:write",
    description: "Cria ou atualiza uma empresa/iniciativa na secção /empresas.",
    declaration: {
      name: "create_or_update_business",
      description: "Cria ou atualiza uma empresa na tabela businesses com missão, visão, tagline e capa opcional.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: "UUID existente (opcional)." },
          name: { type: Type.STRING, description: "Nome da empresa ou iniciativa." },
          slug: { type: Type.STRING, description: "Slug único (opcional)." },
          tagline: { type: Type.STRING, description: "Frase curta de posicionamento." },
          description: { type: Type.STRING, description: "Descrição detalhada da empresa." },
          mission: { type: Type.STRING, description: "Missão (opcional)." },
          vision: { type: Type.STRING, description: "Visão (opcional)." },
          website: { type: Type.STRING, description: "Website HTTPS (opcional)." },
          cover_url: { type: Type.STRING, description: "URL de capa (opcional)." },
          generate_cover: {
            type: Type.BOOLEAN,
            description: "Se true, gera automaticamente um poster editorial 16:9 de capa.",
          },
          publish: {
            type: Type.BOOLEAN,
            description: "Se true publica em /empresas; se false fica em rascunho.",
          },
        },
        required: ["name", "tagline", "description"],
      },
    },
    mcpInputSchema: {
      type: "object",
      required: ["name", "tagline", "description"],
      properties: {
        id: { type: "string" },
        name: { type: "string" },
        slug: { type: "string" },
        tagline: { type: "string" },
        description: { type: "string" },
        mission: { type: "string" },
        vision: { type: "string" },
        website: { type: "string" },
        cover_url: { type: "string" },
        generate_cover: { type: "boolean" },
        publish: { type: "boolean" },
      },
    },
  },
  {
    name: "generate_poster",
    requiredScope: "posters:write",
    description: "Gera um poster visual editorial por IA (16:9, 3:4 ou 1:1) e opcionalmente aplica-o a um post, produto, app ou empresa.",
    declaration: {
      name: "generate_poster",
      description:
        "Gera um poster visual editorial personalizado por IA e guarda-o no armazenamento público, podendo associá-lo diretamente a um item existente.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          prompt: { type: Type.STRING, description: "Briefing visual e temático do poster." },
          title: { type: Type.STRING, description: "Título principal exibido no poster (opcional)." },
          subtitle: { type: Type.STRING, description: "Subtítulo no poster (opcional)." },
          badge: { type: Type.STRING, description: "Etiqueta de topo (opcional)." },
          aspect_ratio: {
            type: Type.STRING,
            description: "Proporção: 16:9 (capa), 3:4 (poster vertical) ou 1:1 (produto).",
          },
          style: {
            type: Type.STRING,
            description: "Estilo: editorial_mono, studio_product, tech_isometric ou brand_accent.",
          },
          theme: {
            type: Type.STRING,
            description: "Tema de contraste: dark ou light.",
          },
          attach_to_type: {
            type: Type.STRING,
            description: "Tipo de entidade para aplicar a imagem automaticamente: post, product, repo ou business.",
          },
          attach_to_id: {
            type: Type.STRING,
            description: "UUID da entidade onde aplicar a imagem gerada.",
          },
        },
        required: ["prompt"],
      },
    },
    mcpInputSchema: {
      type: "object",
      required: ["prompt"],
      properties: {
        prompt: { type: "string" },
        title: { type: "string" },
        subtitle: { type: "string" },
        badge: { type: "string" },
        aspect_ratio: { type: "string", enum: ["16:9", "3:4", "1:1"] },
        style: { type: "string", enum: ["editorial_mono", "studio_product", "tech_isometric", "brand_accent"] },
        theme: { type: "string", enum: ["dark", "light"] },
        attach_to_type: { type: "string", enum: ["post", "product", "repo", "business"] },
        attach_to_id: { type: "string" },
      },
    },
  },
  {
    name: "publish_entity",
    requiredScope: "publish:write",
    description: "Publica ou recolhe para rascunho um post, app/projeto, produto ou empresa existente.",
    declaration: {
      name: "publish_entity",
      description: "Altera o estado de publicação de um post, content_item, produto ou empresa existente.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          entity_type: {
            type: Type.STRING,
            description: "Tipo: post, repo, product ou business.",
          },
          entity_id: { type: Type.STRING, description: "UUID do registo." },
          publish: { type: Type.BOOLEAN, description: "true para publicar, false para voltar a rascunho." },
        },
        required: ["entity_type", "entity_id", "publish"],
      },
    },
    mcpInputSchema: {
      type: "object",
      required: ["entity_type", "entity_id", "publish"],
      properties: {
        entity_type: { type: "string", enum: ["post", "repo", "product", "business"] },
        entity_id: { type: "string" },
        publish: { type: "boolean" },
      },
    },
  },
];

export function getAllowedToolDefinitions(allowedScopes: string[]): ToolDefinitionEntry[] {
  return PLATFORM_TOOL_REGISTRY.filter((entry) => hasScope(allowedScopes, entry.requiredScope));
}

export async function attachImageToEntity(
  dbClient: SupabaseClient,
  entityType: "post" | "product" | "repo" | "business",
  entityId: string,
  imageUrl: string,
): Promise<void> {
  if (entityType === "post") {
    const { error } = await dbClient.from("posts").update({ cover_image: imageUrl }).eq("id", entityId);
    if (error) throw new HttpError(400, `Erro ao associar capa ao artigo: ${error.message}`);
    return;
  }
  if (entityType === "product") {
    const { error } = await dbClient.from("products").update({ image_url: imageUrl }).eq("id", entityId);
    if (error) throw new HttpError(400, `Erro ao associar imagem ao produto: ${error.message}`);
    return;
  }
  if (entityType === "repo") {
    const { error } = await dbClient.from("content_items").update({ thumbnail_url: imageUrl }).eq("id", entityId);
    if (error) throw new HttpError(400, `Erro ao associar miniatura ao item: ${error.message}`);
    return;
  }
  if (entityType === "business") {
    const { error } = await dbClient.from("businesses").update({ cover_url: imageUrl }).eq("id", entityId);
    if (error) throw new HttpError(400, `Erro ao associar capa à empresa: ${error.message}`);
  }
}

export async function setEntityPublishState(
  dbClient: SupabaseClient,
  entityType: "post" | "repo" | "product" | "business",
  entityId: string,
  publish: boolean,
): Promise<void> {
  if (entityType === "post") {
    const { error } = await dbClient.from("posts").update({ published: publish }).eq("id", entityId);
    if (error) throw new HttpError(400, error.message);
    return;
  }
  if (entityType === "repo") {
    const { error } = await dbClient
      .from("content_items")
      .update({ status: publish ? "published" : "draft" })
      .eq("id", entityId);
    if (error) throw new HttpError(400, error.message);
    return;
  }
  if (entityType === "product") {
    const { error } = await dbClient.from("products").update({ is_active: publish }).eq("id", entityId);
    if (error) throw new HttpError(400, error.message);
    return;
  }
  if (entityType === "business") {
    const { error } = await dbClient.from("businesses").update({ is_published: publish }).eq("id", entityId);
    if (error) throw new HttpError(400, error.message);
  }
}

const PostInputSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(3).max(200),
  slug: z.string().trim().max(120).optional(),
  excerpt: z.string().trim().max(400).optional(),
  content: z.string().trim().min(20).max(60000),
  category_slug_or_id: z.string().trim().max(100).optional(),
  access_level: z.enum(["public", "restricted", "premium"]).optional(),
  seo_title: z.string().trim().max(90).optional(),
  seo_description: z.string().trim().max(220).optional(),
  cover_image: z.string().trim().max(1000).optional(),
  generate_cover: z.boolean().optional(),
  cover_style: z.enum(["editorial_mono", "studio_product", "tech_isometric", "brand_accent"]).optional(),
  publish: z.boolean().optional(),
});

const RepoInputSchema = z.object({
  id: z.string().uuid().optional(),
  type: z.enum(["app", "project", "tool", "lab", "content"]),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().min(5).max(1000),
  body: z.string().trim().max(50000).optional(),
  content_url: z.string().trim().max(1000).optional(),
  download_url: z.string().trim().max(1000).optional(),
  platforms: z.string().trim().max(180).optional(),
  version: z.string().trim().max(40).optional(),
  price: z.number().min(0).max(100_000_000).optional(),
  is_premium: z.boolean().optional(),
  thumbnail_url: z.string().trim().max(1000).optional(),
  generate_cover: z.boolean().optional(),
  publish: z.boolean().optional(),
});

const ProductInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(180),
  description: z.string().trim().min(5).max(2000),
  price: z.number().min(0).max(100_000_000),
  currency: z.enum(["AOA", "USD", "EUR"]).optional(),
  usd_price: z.number().min(0).max(1_000_000).optional(),
  type: z.enum(["digital", "course", "template", "ebook"]).optional(),
  delivery_note: z.string().trim().max(300).optional(),
  checkout_url: z.string().trim().max(1000).optional(),
  whatsapp_url: z.string().trim().max(300).optional(),
  image_url: z.string().trim().max(1000).optional(),
  generate_cover: z.boolean().optional(),
  publish: z.boolean().optional(),
});

const BusinessInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(160),
  slug: z.string().trim().max(120).optional(),
  tagline: z.string().trim().min(2).max(240),
  description: z.string().trim().min(5).max(5000),
  mission: z.string().trim().max(1000).optional(),
  vision: z.string().trim().max(1000).optional(),
  website: z.string().trim().max(1000).optional(),
  cover_url: z.string().trim().max(1000).optional(),
  generate_cover: z.boolean().optional(),
  publish: z.boolean().optional(),
});

const PosterToolSchema = z.object({
  prompt: z.string().trim().min(3).max(1000),
  title: z.string().trim().max(120).optional(),
  subtitle: z.string().trim().max(220).optional(),
  badge: z.string().trim().max(60).optional(),
  aspect_ratio: z.enum(["16:9", "3:4", "1:1"]).optional(),
  style: z.enum(["editorial_mono", "studio_product", "tech_isometric", "brand_accent"]).optional(),
  theme: z.enum(["dark", "light"]).optional(),
  attach_to_type: z.enum(["post", "product", "repo", "business"]).optional(),
  attach_to_id: z.string().uuid().optional(),
});

const PublishEntitySchema = z.object({
  entity_type: z.enum(["post", "repo", "product", "business"]),
  entity_id: z.string().uuid(),
  publish: z.boolean(),
});

export async function executePlatformTool(
  toolName: string,
  rawArgs: Record<string, unknown>,
  dbClient: SupabaseClient,
  policy: ExecutionPolicy,
): Promise<{ result: Record<string, unknown>; actionRecord?: ExecutedActionRecord }> {
  const toolDef = PLATFORM_TOOL_REGISTRY.find((t) => t.name === toolName);
  if (!toolDef) {
    throw new HttpError(400, `Ferramenta desconhecida: ${toolName}`);
  }
  if (!hasScope(policy.allowedScopes, toolDef.requiredScope)) {
    throw new HttpError(403, `Permissão insuficiente (${toolDef.requiredScope}) para ${toolName}.`);
  }

  if (toolName === "list_categories") {
    const { data, error } = await dbClient
      .from("categories")
      .select("id,name,slug")
      .order("name", { ascending: true });
    if (error) throw new HttpError(500, error.message);
    return { result: { categories: data ?? [] } };
  }

  if (toolName === "list_recent_items") {
    const limit = Math.min(15, Math.max(1, Number(rawArgs.limit ?? 6)));
    const [postsRes, repoRes, productsRes, bizRes] = await Promise.all([
      dbClient
        .from("posts")
        .select("id,title,slug,published,created_at")
        .order("created_at", { ascending: false })
        .limit(limit),
      dbClient
        .from("content_items")
        .select("id,type,title,status,created_at")
        .order("created_at", { ascending: false })
        .limit(limit),
      dbClient
        .from("products")
        .select("id,name,price,currency,type,is_active,created_at")
        .order("created_at", { ascending: false })
        .limit(limit),
      dbClient
        .from("businesses")
        .select("id,name,slug,is_published,created_at")
        .order("created_at", { ascending: false })
        .limit(limit),
    ]);

    return {
      result: {
        posts: postsRes.data ?? [],
        repo_items: repoRes.data ?? [],
        products: productsRes.data ?? [],
        businesses: bizRes.data ?? [],
      },
    };
  }

  if (toolName === "get_operational_summary") {
    const [
      postsAll,
      postsDrafts,
      repoAll,
      productsAll,
      bizAll,
      unreadContacts,
      pendingPayments,
      pendingPurchases,
      metricsLatest,
    ] = await Promise.all([
      dbClient.from("posts").select("id", { count: "exact", head: true }),
      dbClient.from("posts").select("id", { count: "exact", head: true }).eq("published", false),
      dbClient.from("content_items").select("id", { count: "exact", head: true }),
      dbClient.from("products").select("id", { count: "exact", head: true }),
      dbClient.from("businesses").select("id", { count: "exact", head: true }),
      dbClient.from("contact_messages").select("id", { count: "exact", head: true }).eq("status", "unread"),
      dbClient.from("manual_payment_reviews").select("id", { count: "exact", head: true }).eq("status", "pending"),
      dbClient.from("purchases").select("id", { count: "exact", head: true }).eq("status", "pending"),
      dbClient
        .from("daily_metrics")
        .select("date,page_views,unique_visitors,total_sales,revenue")
        .order("date", { ascending: false })
        .limit(7),
    ]);

    const summaryPayload = {
      blog_total: postsAll.count ?? 0,
      blog_drafts: postsDrafts.count ?? 0,
      repo_items_total: repoAll.count ?? 0,
      products_total: productsAll.count ?? 0,
      businesses_total: bizAll.count ?? 0,
      unread_contact_messages: unreadContacts.count ?? 0,
      pending_payment_reviews: pendingPayments.count ?? 0,
      pending_purchases: pendingPurchases.count ?? 0,
      recent_daily_metrics: metricsLatest.data ?? [],
    };

    return {
      result: summaryPayload,
      actionRecord: {
        toolName,
        entityType: "operations",
        status: "executed",
        summary: `Resumo operacional consultado: ${summaryPayload.blog_total} artigos (${summaryPayload.blog_drafts} rascunhos), ${summaryPayload.pending_payment_reviews} pagamentos pendentes, ${summaryPayload.unread_contact_messages} mensagens por ler.`,
        payload: summaryPayload,
      },
    };
  }

  if (toolName === "create_or_update_post") {
    const input = PostInputSchema.parse(rawArgs);
    const shouldPublish = resolvePublishFlag(input.publish, policy);

    let categoryId: string | null = null;
    if (input.category_slug_or_id) {
      const candidate = input.category_slug_or_id.trim();
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(candidate);
      if (isUuid) {
        categoryId = candidate;
      } else {
        const { data: cat } = await dbClient
          .from("categories")
          .select("id")
          .or(`slug.eq.${slugify(candidate)},name.ilike.%${candidate}%`)
          .limit(1)
          .maybeSingle();
        if (cat?.id) categoryId = String(cat.id);
      }
    }

    let coverUrl = assertSafeHttpUrl(input.cover_image);
    if (!coverUrl && input.generate_cover) {
      const generated = await generatePosterWithGemini(
        {
          prompt: `${input.title}. ${input.excerpt ?? ""}`,
          title: input.title,
          subtitle: input.excerpt,
          badge: "ARTIGO · BLOG",
          aspectRatio: "16:9",
          style: input.cover_style ?? "editorial_mono",
          theme: "dark",
        },
        dbClient,
      );
      coverUrl = generated.imageUrl;
    }

    const baseSlug = slugify(input.slug || input.title) || `artigo-${Date.now()}`;
    const excerpt =
      input.excerpt ||
      input.content
        .replace(/[#>*`]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 180);

    if (input.id) {
      const updatePatch: Record<string, unknown> = {
        title: input.title,
        content: input.content,
        excerpt,
        seo_title: input.seo_title || input.title.slice(0, 60),
        seo_description: input.seo_description || excerpt.slice(0, 156),
        published: shouldPublish,
      };
      if (categoryId) updatePatch.category_id = categoryId;
      if (input.access_level) updatePatch.access_level = input.access_level;
      if (coverUrl) updatePatch.cover_image = coverUrl;

      const { data, error } = await dbClient
        .from("posts")
        .update(updatePatch)
        .eq("id", input.id)
        .select("id,title,slug,published,cover_image")
        .single();
      if (error) throw new HttpError(400, `Falha ao atualizar artigo: ${error.message}`);

      const status = data.published ? "published" : "draft";
      const summary = `Artigo "${data.title}" atualizado (${status === "published" ? "publicado" : "rascunho"}).`;
      const logId = await logAction(dbClient, policy, {
        toolName,
        entityType: "post",
        entityId: String(data.id),
        status,
        summary,
        inputPayload: { title: input.title, slug: data.slug, generate_cover: Boolean(input.generate_cover) },
        resultPayload: { id: data.id, slug: data.slug, published: data.published },
      });

      const actionRecord: ExecutedActionRecord = {
        logId,
        toolName,
        entityType: "post",
        entityId: String(data.id),
        title: String(data.title),
        slug: String(data.slug),
        status,
        publicPath: `/blog/${data.slug}`,
        adminPath: "/admin/conteudo",
        previewImageUrl: data.cover_image ? String(data.cover_image) : undefined,
        summary,
      };
      return { result: { ok: true, post: data, action: actionRecord }, actionRecord };
    }

    const uniqueSlug = await ensureUniqueSlug(dbClient, "posts", baseSlug);
    const { data, error } = await dbClient
      .from("posts")
      .insert({
        title: input.title,
        slug: uniqueSlug,
        excerpt,
        content: input.content,
        cover_image: coverUrl,
        category_id: categoryId,
        access_level: input.access_level ?? "public",
        content_type: "blog",
        seo_title: input.seo_title || input.title.slice(0, 60),
        seo_description: input.seo_description || excerpt.slice(0, 156),
        published: shouldPublish,
        author_id: policy.actorUserId,
      })
      .select("id,title,slug,published,cover_image")
      .single();

    if (error) throw new HttpError(400, `Falha ao criar artigo: ${error.message}`);

    const status = data.published ? "published" : "draft";
    const summary = `Artigo "${data.title}" criado em ${status === "published" ? "modo publicado" : "rascunho"}.`;
    const logId = await logAction(dbClient, policy, {
      toolName,
      entityType: "post",
      entityId: String(data.id),
      status,
      summary,
      inputPayload: { title: input.title, slug: data.slug, generate_cover: Boolean(input.generate_cover) },
      resultPayload: { id: data.id, slug: data.slug, published: data.published },
    });

    const actionRecord: ExecutedActionRecord = {
      logId,
      toolName,
      entityType: "post",
      entityId: String(data.id),
      title: String(data.title),
      slug: String(data.slug),
      status,
      publicPath: `/blog/${data.slug}`,
      adminPath: "/admin/conteudo",
      previewImageUrl: data.cover_image ? String(data.cover_image) : undefined,
      summary,
    };

    return { result: { ok: true, post: data, action: actionRecord }, actionRecord };
  }

  if (toolName === "create_or_update_repo_item") {
    const input = RepoInputSchema.parse(rawArgs);
    const shouldPublish = resolvePublishFlag(input.publish, policy);
    let thumbUrl = assertSafeHttpUrl(input.thumbnail_url);

    if (!thumbUrl && input.generate_cover) {
      const generated = await generatePosterWithGemini(
        {
          prompt: `${input.title} (${input.type}). ${input.description}`,
          title: input.title,
          subtitle: input.description,
          badge: input.type.toUpperCase(),
          aspectRatio: "16:9",
          style: "tech_isometric",
          theme: "dark",
        },
        dbClient,
      );
      thumbUrl = generated.imageUrl;
    }

    const rowData = {
      type: input.type,
      title: input.title,
      description: input.description,
      body: input.body ?? null,
      content_url: assertSafeHttpUrl(input.content_url),
      download_url: assertSafeHttpUrl(input.download_url),
      platforms: input.platforms ?? null,
      version: input.version ?? "1.0.0",
      price: input.price ?? 0,
      is_premium: input.is_premium ?? false,
      status: shouldPublish ? "published" : "draft",
      ...(thumbUrl ? { thumbnail_url: thumbUrl } : {}),
    };

    const query = input.id
      ? dbClient.from("content_items").update(rowData).eq("id", input.id)
      : dbClient.from("content_items").insert(rowData);

    const { data, error } = await query
      .select("id,type,title,status,thumbnail_url,content_url")
      .single();

    if (error) throw new HttpError(400, `Falha ao guardar item no repositório: ${error.message}`);

    const status = data.status === "published" ? "published" : "draft";
    const routeSegment =
      data.type === "app"
        ? "apps"
        : data.type === "project"
          ? "projetos"
          : data.type === "tool"
            ? "ferramentas"
            : data.type === "lab"
              ? "lab"
              : "conteudos";

    const summary = `${data.type.toUpperCase()} "${data.title}" ${input.id ? "atualizada" : "criada"} (${status === "published" ? "publicada" : "rascunho"}).`;
    const logId = await logAction(dbClient, policy, {
      toolName,
      entityType: "repo",
      entityId: String(data.id),
      status,
      summary,
      inputPayload: { type: data.type, title: data.title },
      resultPayload: { id: data.id, status: data.status },
    });

    const actionRecord: ExecutedActionRecord = {
      logId,
      toolName,
      entityType: "repo",
      entityId: String(data.id),
      title: String(data.title),
      status,
      publicPath: `/${routeSegment}/${data.id}`,
      adminPath: "/admin/projetos",
      previewImageUrl: data.thumbnail_url ? String(data.thumbnail_url) : undefined,
      summary,
    };

    return { result: { ok: true, item: data, action: actionRecord }, actionRecord };
  }

  if (toolName === "create_or_update_product") {
    const input = ProductInputSchema.parse(rawArgs);
    const shouldPublish = resolvePublishFlag(input.publish, policy);
    let imageUrl = assertSafeHttpUrl(input.image_url);

    if (!imageUrl && input.generate_cover) {
      const generated = await generatePosterWithGemini(
        {
          prompt: `Produto ${input.name}. ${input.description}`,
          title: input.name,
          subtitle: `${input.price.toLocaleString("pt-PT")} ${input.currency ?? "AOA"}`,
          badge: `PRODUTO · ${(input.type ?? "digital").toUpperCase()}`,
          aspectRatio: "1:1",
          style: "studio_product",
          theme: "dark",
        },
        dbClient,
      );
      imageUrl = generated.imageUrl;
    }

    const paymentMetadata = {
      methods: ["multicaixa", "bai_direto", "paypal"],
      ...(typeof input.usd_price === "number" ? { usd_price: input.usd_price } : {}),
      ...(input.delivery_note ? { delivery: input.delivery_note } : {}),
    };

    const rowData = {
      name: input.name,
      description: input.description,
      price: input.price,
      currency: input.currency ?? "AOA",
      type: input.type ?? "digital",
      checkout_url: assertSafeHttpUrl(input.checkout_url),
      whatsapp_url: input.whatsapp_url ?? "+244955142515",
      payment_metadata: paymentMetadata,
      is_active: shouldPublish,
      ...(imageUrl ? { image_url: imageUrl } : {}),
    };

    const query = input.id
      ? dbClient.from("products").update(rowData).eq("id", input.id)
      : dbClient.from("products").insert(rowData);

    const { data, error } = await query
      .select("id,name,price,currency,type,is_active,image_url")
      .single();

    if (error) throw new HttpError(400, `Falha ao guardar produto: ${error.message}`);

    const status = data.is_active ? "published" : "draft";
    const summary = `Produto "${data.name}" (${data.price} ${data.currency}) ${input.id ? "atualizado" : "criado"} (${status === "published" ? "ativo na loja" : "rascunho inativo"}).`;
    const logId = await logAction(dbClient, policy, {
      toolName,
      entityType: "product",
      entityId: String(data.id),
      status,
      summary,
      inputPayload: { name: data.name, price: data.price, currency: data.currency },
      resultPayload: { id: data.id, is_active: data.is_active },
    });

    const actionRecord: ExecutedActionRecord = {
      logId,
      toolName,
      entityType: "product",
      entityId: String(data.id),
      title: String(data.name),
      status,
      publicPath: `/produtos/${data.id}`,
      adminPath: "/admin/ofertas",
      previewImageUrl: data.image_url ? String(data.image_url) : undefined,
      summary,
    };

    return { result: { ok: true, product: data, action: actionRecord }, actionRecord };
  }

  if (toolName === "create_or_update_business") {
    const input = BusinessInputSchema.parse(rawArgs);
    const shouldPublish = resolvePublishFlag(input.publish, policy);
    let coverUrl = assertSafeHttpUrl(input.cover_url);

    if (!coverUrl && input.generate_cover) {
      const generated = await generatePosterWithGemini(
        {
          prompt: `Empresa ${input.name}. ${input.tagline}. ${input.description}`,
          title: input.name,
          subtitle: input.tagline,
          badge: "INICIATIVA · EMPRESA",
          aspectRatio: "16:9",
          style: "brand_accent",
          theme: "dark",
        },
        dbClient,
      );
      coverUrl = generated.imageUrl;
    }

    const baseSlug = slugify(input.slug || input.name) || `empresa-${Date.now()}`;
    const uniqueSlug = input.id ? baseSlug : await ensureUniqueSlug(dbClient, "businesses", baseSlug);

    const rowData = {
      name: input.name,
      slug: uniqueSlug,
      tagline: input.tagline,
      description: input.description,
      mission: input.mission ?? null,
      vision: input.vision ?? null,
      website: assertSafeHttpUrl(input.website),
      is_published: shouldPublish,
      ...(coverUrl ? { cover_url: coverUrl } : {}),
    };

    const query = input.id
      ? dbClient.from("businesses").update(rowData).eq("id", input.id)
      : dbClient.from("businesses").insert(rowData);

    const { data, error } = await query
      .select("id,name,slug,is_published,cover_url")
      .single();

    if (error) throw new HttpError(400, `Falha ao guardar empresa: ${error.message}`);

    const status = data.is_published ? "published" : "draft";
    const summary = `Empresa "${data.name}" ${input.id ? "atualizada" : "criada"} (${status === "published" ? "publicada" : "rascunho"}).`;
    const logId = await logAction(dbClient, policy, {
      toolName,
      entityType: "business",
      entityId: String(data.id),
      status,
      summary,
      inputPayload: { name: data.name, slug: data.slug },
      resultPayload: { id: data.id, is_published: data.is_published },
    });

    const actionRecord: ExecutedActionRecord = {
      logId,
      toolName,
      entityType: "business",
      entityId: String(data.id),
      title: String(data.name),
      slug: String(data.slug),
      status,
      publicPath: `/empresas/${data.slug}`,
      adminPath: "/admin/empresas",
      previewImageUrl: data.cover_url ? String(data.cover_url) : undefined,
      summary,
    };

    return { result: { ok: true, business: data, action: actionRecord }, actionRecord };
  }

  if (toolName === "generate_poster") {
    const input = PosterToolSchema.parse(rawArgs);
    const poster = await generatePosterWithGemini(
      {
        prompt: input.prompt,
        title: input.title,
        subtitle: input.subtitle,
        badge: input.badge,
        aspectRatio: input.aspect_ratio as PosterAspectRatio | undefined,
        style: input.style as PosterStyle | undefined,
        theme: input.theme as PosterTheme | undefined,
      },
      dbClient,
    );

    if (input.attach_to_type && input.attach_to_id) {
      await attachImageToEntity(dbClient, input.attach_to_type, input.attach_to_id, poster.imageUrl);
    }

    const summary = input.attach_to_id
      ? `Poster "${poster.spec.headline}" (${poster.aspectRatio}) gerado e aplicado a ${input.attach_to_type}.`
      : `Poster editorial "${poster.spec.headline}" (${poster.aspectRatio}) gerado.`;

    const logId = await logAction(dbClient, policy, {
      toolName,
      entityType: "poster",
      entityId: input.attach_to_id ?? poster.storagePath ?? undefined,
      status: "executed",
      summary,
      inputPayload: {
        prompt: input.prompt,
        aspectRatio: poster.aspectRatio,
        style: poster.style,
        attach_to_type: input.attach_to_type,
        attach_to_id: input.attach_to_id,
      },
      resultPayload: {
        imageUrl: poster.imageUrl,
        bucket: poster.bucket,
        storagePath: poster.storagePath,
      },
    });

    const actionRecord: ExecutedActionRecord = {
      logId,
      toolName,
      entityType: "poster",
      entityId: input.attach_to_id,
      title: poster.spec.headline,
      status: "executed",
      previewImageUrl: poster.imageUrl,
      summary,
      payload: {
        aspectRatio: poster.aspectRatio,
        style: poster.style,
        theme: poster.theme,
        storagePath: poster.storagePath,
        bucket: poster.bucket,
        spec: poster.spec,
      },
    };

    return {
      result: {
        ok: true,
        imageUrl: poster.imageUrl,
        width: poster.width,
        height: poster.height,
        spec: poster.spec,
        action: actionRecord,
      },
      actionRecord,
    };
  }

  if (toolName === "publish_entity") {
    const input = PublishEntitySchema.parse(rawArgs);
    if (input.publish && !policy.canPublishDirectly) {
      throw new HttpError(
        403,
        "Este agente externo apenas pode guardar rascunhos e não tem permissão para publicar diretamente.",
      );
    }

    await setEntityPublishState(dbClient, input.entity_type, input.entity_id, input.publish);
    const status = input.publish ? "published" : "draft";
    const summary = `Estado de ${input.entity_type} (${input.entity_id}) alterado para ${status === "published" ? "publicado" : "rascunho"}.`;

    const logId = await logAction(dbClient, policy, {
      toolName,
      entityType: input.entity_type,
      entityId: input.entity_id,
      status,
      summary,
      inputPayload: input,
      resultPayload: { published: input.publish },
    });

    const actionRecord: ExecutedActionRecord = {
      logId,
      toolName,
      entityType: input.entity_type,
      entityId: input.entity_id,
      status,
      summary,
    };

    return { result: { ok: true, action: actionRecord }, actionRecord };
  }

  throw new HttpError(400, `Ferramenta não implementada: ${toolName}`);
}

async function ensureUniqueSlug(
  dbClient: SupabaseClient,
  table: "posts" | "businesses",
  candidate: string,
): Promise<string> {
  const { data } = await dbClient
    .from(table)
    .select("slug")
    .eq("slug", candidate)
    .maybeSingle();

  if (!data) return candidate;
  return `${candidate}-${Math.random().toString(36).slice(2, 6)}`;
}
