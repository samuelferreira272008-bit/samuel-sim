import crypto from "node:crypto";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { HttpError } from "./types.ts";

export const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  "https://eagqdnmzgoodmxfkqprd.supabase.co";

export const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_VAKy-L2r4tZeWEKiczfHlg_J999Ndo5";

export function getServiceRoleKey(): string {
  return process.env.SUPABASE_SERVICE_ROLE_KEY || "";
}

export function createUserSupabaseClient(bearerToken: string): SupabaseClient {
  const normalized = bearerToken.startsWith("Bearer ")
    ? bearerToken
    : `Bearer ${bearerToken}`;
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: normalized } },
  });
}

export function getServiceSupabaseClient(): SupabaseClient | null {
  const key = getServiceRoleKey().trim();
  if (!key) return null;
  return createClient(SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface AdminAuthContext {
  user: User;
  userClient: SupabaseClient;
  dbClient: SupabaseClient;
  hasServiceRole: boolean;
}

export async function verifyAdminFromHeader(
  authHeader: string | undefined,
): Promise<AdminAuthContext> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new HttpError(401, "Sessão de administrador necessária.");
  }

  const userClient = createUserSupabaseClient(authHeader);
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    throw new HttpError(401, "Sessão inválida ou expirada.");
  }

  const { data: isAdmin, error: roleError } = await userClient.rpc("has_role", {
    _user_id: userData.user.id,
    _role: "admin",
  });

  if (roleError || !isAdmin) {
    throw new HttpError(403, "Acesso restrito a administradores.");
  }

  const serviceClient = getServiceSupabaseClient();

  return {
    user: userData.user,
    userClient,
    dbClient: serviceClient ?? userClient,
    hasServiceRole: Boolean(serviceClient),
  };
}

export interface AgentKeyRecord {
  id: string;
  name: string;
  token_prefix: string;
  scopes: string[];
  can_publish_directly: boolean;
  created_by: string;
  expires_at: string | null;
  revoked_at: string | null;
}

export interface AgentAuthContext {
  keyRecord: AgentKeyRecord;
  dbClient: SupabaseClient;
}

export function hashAgentToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateAgentTokenSecret(): {
  rawToken: string;
  tokenPrefix: string;
  tokenHash: string;
} {
  const randomPart = crypto.randomBytes(24).toString("base64url");
  const rawToken = `ss_agent_${randomPart}`;
  return {
    rawToken,
    tokenPrefix: rawToken.slice(0, 16),
    tokenHash: hashAgentToken(rawToken),
  };
}

export async function verifyAgentFromHeader(
  authHeader: string | undefined,
): Promise<AgentAuthContext> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new HttpError(401, "Token de agente Bearer obrigatório.");
  }

  const rawToken = authHeader.slice("Bearer ".length).trim();
  if (!rawToken.startsWith("ss_agent_")) {
    throw new HttpError(401, "Formato de token de agente inválido.");
  }

  const serviceClient = getServiceSupabaseClient();
  if (!serviceClient) {
    throw new HttpError(
      503,
      "SUPABASE_SERVICE_ROLE_KEY não configurada no servidor para agentes externos/MCP.",
    );
  }

  const tokenHash = hashAgentToken(rawToken);
  const { data, error } = await serviceClient
    .from("ai_agent_keys")
    .select("id,name,token_prefix,scopes,can_publish_directly,created_by,expires_at,revoked_at")
    .eq("token_hash", tokenHash)
    .is("revoked_at", null)
    .maybeSingle();

  if (error) {
    throw new HttpError(
      500,
      "Não foi possível validar o token de agente. Verifica se a migração SQL foi aplicada.",
    );
  }

  if (!data) {
    throw new HttpError(401, "Token de agente inválido ou revogado.");
  }

  if (data.expires_at && new Date(data.expires_at).getTime() < Date.now()) {
    throw new HttpError(401, "Token de agente expirado.");
  }

  await serviceClient
    .from("ai_agent_keys")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", data.id);

  const scopes = Array.isArray(data.scopes)
    ? data.scopes.map((s) => String(s))
    : [];

  return {
    keyRecord: {
      id: String(data.id),
      name: String(data.name),
      token_prefix: String(data.token_prefix),
      scopes,
      can_publish_directly: Boolean(data.can_publish_directly),
      created_by: String(data.created_by),
      expires_at: data.expires_at ? String(data.expires_at) : null,
      revoked_at: data.revoked_at ? String(data.revoked_at) : null,
    },
    dbClient: serviceClient,
  };
}
