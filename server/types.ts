export type PublishingMode = "draft" | "auto_publish";

export type ActorType = "copilot" | "mcp" | "rest_api";

export type EntityType = "post" | "repo" | "product" | "business" | "poster" | "operations";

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
  entityType: EntityType;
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

export class HttpError extends Error {
  statusCode: number;
  details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
    this.details = details;
  }
}
