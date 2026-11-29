import { supabase } from "@/integrations/supabase/client";

export type PublishingMode = "draft" | "auto_publish";
export type PosterAspectRatio = "16:9" | "3:4" | "1:1";
export type PosterStyle =
  | "editorial_mono"
  | "studio_product"
  | "tech_isometric"
  | "brand_accent";
export type PosterTheme = "dark" | "light";

export interface ExecutedActionRecord {
  logId?: string;
  toolName: string;
  entityType: "post" | "repo" | "product" | "business" | "poster" | "operations";
  entityId?: string;
  title?: string;
  slug?: string;
  status: "draft" | "published" | "executed" | "failed" | "discarded";
  publicPath?: string;
  adminPath?: string;
  previewImageUrl?: string;
  summary: string;
  payload?: Record<string, unknown>;
}

export interface AiManagerStatus {
  geminiConfigured: boolean;
  copilotModel: string;
  externalAgentsReady: boolean;
  serviceRoleConfigured: boolean;
  migrationPending: boolean;
  settings: {
    id?: string;
    enabled: boolean;
    instructions: string;
    publishingMode: PublishingMode;
    brandVoice: string;
    allowedScopes: string[];
    migrationPending: boolean;
  };
}

export interface CopilotTurn {
  role: "user" | "model";
  text: string;
}

export interface CopilotResponse {
  reply: string;
  actions: ExecutedActionRecord[];
  model: string;
  tokensUsed: number;
  publishingMode: PublishingMode;
}

export interface GeneratedPosterResponse {
  imageUrl: string;
  storagePath: string | null;
  bucket: string | null;
  mimeType: string;
  width: number;
  height: number;
  aspectRatio: PosterAspectRatio;
  style: PosterStyle;
  theme: PosterTheme;
  spec: {
    kicker: string;
    headline: string;
    subheadline: string;
    highlights: string[];
    footerTag: string;
    motif: string;
  };
  svgMarkup: string;
}

export interface AttachableTargets {
  posts: Array<{ id: string; title: string; slug: string; published: boolean; cover_image: string | null }>;
  repo: Array<{ id: string; type: string; title: string; status: string; thumbnail_url: string | null }>;
  products: Array<{ id: string; name: string; price: number; currency: string; is_active: boolean; image_url: string | null }>;
  businesses: Array<{ id: string; name: string; slug: string; is_published: boolean; cover_url: string | null }>;
}

export interface AgentTokenRow {
  id: string;
  name: string;
  token_prefix: string;
  scopes: string[];
  can_publish_directly: boolean;
  last_used_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface ActionLogRow {
  id: string;
  actor_type: "copilot" | "mcp" | "rest_api";
  actor_label: string;
  tool_name: string;
  entity_type: string | null;
  entity_id: string | null;
  status: string;
  summary: string | null;
  input_payload: Record<string, unknown>;
  result_payload: Record<string, unknown>;
  created_at: string;
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error("Sessão expirada. Inicia sessão novamente como administrador.");
  }
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

async function apiRequest<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(url, {
    ...init,
    headers: {
      ...headers,
      ...(init.headers as Record<string, string> | undefined),
    },
  });

  const body = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(body.error || `Erro HTTP ${res.status}`);
  }
  return body;
}

export const aiManagerApi = {
  getStatus: () => apiRequest<AiManagerStatus>("/api/ai-manager/status"),

  runCopilot: (payload: {
    message: string;
    history?: CopilotTurn[];
    overridePublishingMode?: PublishingMode;
  }) =>
    apiRequest<CopilotResponse>("/api/ai-manager/copilot", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  generatePoster: (payload: {
    prompt: string;
    title?: string;
    subtitle?: string;
    badge?: string;
    aspectRatio?: PosterAspectRatio;
    style?: PosterStyle;
    theme?: PosterTheme;
    attachToType?: "post" | "product" | "repo" | "business";
    attachToId?: string;
  }) =>
    apiRequest<GeneratedPosterResponse>("/api/ai-manager/poster", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  attachPoster: (payload: {
    entityType: "post" | "product" | "repo" | "business";
    entityId: string;
    imageUrl: string;
  }) =>
    apiRequest<{ ok: boolean }>("/api/ai-manager/poster/attach", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  setEntityPublished: (payload: {
    entityType: "post" | "repo" | "product" | "business";
    entityId: string;
    publish: boolean;
    logId?: string;
  }) =>
    apiRequest<{ ok: boolean; published: boolean }>("/api/ai-manager/publish", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getTargets: () => apiRequest<AttachableTargets>("/api/ai-manager/targets"),

  getLogs: (limit = 40) =>
    apiRequest<{ logs: ActionLogRow[]; migrationPending: boolean }>(
      `/api/ai-manager/logs?limit=${limit}`,
    ),

  getTokens: () =>
    apiRequest<{ tokens: AgentTokenRow[]; migrationPending: boolean }>("/api/ai-manager/tokens"),

  createToken: (payload: {
    name: string;
    scopes: string[];
    canPublishDirectly: boolean;
    expiresInDays?: number;
  }) =>
    apiRequest<{ token: AgentTokenRow; rawSecret: string }>("/api/ai-manager/tokens", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  revokeToken: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/ai-manager/tokens/${id}/revoke`, {
      method: "POST",
    }),
};
