import crypto from "node:crypto";
import { Type } from "@google/genai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { GEMINI_COPILOT_MODEL, getGeminiClient } from "./geminiClient.ts";
import type { PosterAspectRatio, PosterStyle, PosterTheme } from "./types.ts";

export interface PosterInput {
  prompt: string;
  aspectRatio?: PosterAspectRatio;
  style?: PosterStyle;
  theme?: PosterTheme;
  title?: string;
  subtitle?: string;
  badge?: string;
}

export interface PosterSpec {
  kicker: string;
  headline: string;
  subheadline: string;
  highlights: string[];
  footerTag: string;
  motif:
    | "grid_orbital"
    | "blueprint_nodes"
    | "bauhaus_stack"
    | "waveform_signal"
    | "isometric_cube";
}

export interface GeneratedPosterResult {
  imageUrl: string;
  storagePath: string | null;
  bucket: string | null;
  mimeType: string;
  width: number;
  height: number;
  aspectRatio: PosterAspectRatio;
  style: PosterStyle;
  theme: PosterTheme;
  spec: PosterSpec;
  svgMarkup: string;
}

const ASPECT_DIMENSIONS: Record<PosterAspectRatio, { width: number; height: number }> = {
  "16:9": { width: 1600, height: 900 },
  "3:4": { width: 1200, height: 1600 },
  "1:1": { width: 1200, height: 1200 },
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

function resolvePalette(style: PosterStyle, theme: PosterTheme) {
  const isDark = theme === "dark";
  if (style === "brand_accent") {
    return isDark
      ? {
          bg: "#090B0E",
          bgSecondary: "#11161D",
          fg: "#F7F8FA",
          muted: "#9AA3B2",
          accent: "#10B981",
          accentSoft: "rgba(16, 185, 129, 0.16)",
          border: "#222934",
        }
      : {
          bg: "#F8FAF9",
          bgSecondary: "#EEF2F0",
          fg: "#0B0F0E",
          muted: "#4B5563",
          accent: "#059669",
          accentSoft: "rgba(5, 150, 105, 0.12)",
          border: "#D5DDD9",
        };
  }

  if (style === "tech_isometric") {
    return isDark
      ? {
          bg: "#07090D",
          bgSecondary: "#0F131A",
          fg: "#F9FAFB",
          muted: "#9CA3AF",
          accent: "#38BDF8",
          accentSoft: "rgba(56, 189, 248, 0.15)",
          border: "#1E2633",
        }
      : {
          bg: "#F7F9FC",
          bgSecondary: "#EDF2F7",
          fg: "#0A0E14",
          muted: "#475569",
          accent: "#0284C7",
          accentSoft: "rgba(2, 132, 199, 0.12)",
          border: "#CBD5E1",
        };
  }

  if (style === "studio_product") {
    return isDark
      ? {
          bg: "#0C0B0A",
          bgSecondary: "#171513",
          fg: "#FAFAF9",
          muted: "#A8A29E",
          accent: "#F59E0B",
          accentSoft: "rgba(245, 158, 11, 0.16)",
          border: "#292524",
        }
      : {
          bg: "#FAF9F7",
          bgSecondary: "#F1EFEA",
          fg: "#111110",
          muted: "#57534E",
          accent: "#D97706",
          accentSoft: "rgba(217, 119, 6, 0.12)",
          border: "#E0DDD5",
        };
  }

  return isDark
    ? {
        bg: "#09090B",
        bgSecondary: "#131316",
        fg: "#FAFAFA",
        muted: "#A1A1AA",
        accent: "#E4E4E7",
        accentSoft: "rgba(255, 255, 255, 0.08)",
        border: "#27272A",
      }
    : {
        bg: "#FFFFFF",
        bgSecondary: "#F4F4F5",
        fg: "#09090B",
        muted: "#52525B",
        accent: "#18181B",
        accentSoft: "rgba(9, 9, 11, 0.06)",
        border: "#E4E4E7",
      };
}

function renderMotifSvg(
  motif: PosterSpec["motif"],
  cx: number,
  cy: number,
  scale: number,
  accent: string,
  border: string,
  accentSoft: string,
): string {
  if (motif === "grid_orbital") {
    return `
      <g transform="translate(${cx}, ${cy}) scale(${scale})">
        <circle cx="0" cy="0" r="180" fill="none" stroke="${border}" stroke-width="1.5" stroke-dasharray="6 8" />
        <circle cx="0" cy="0" r="130" fill="${accentSoft}" stroke="${accent}" stroke-width="1.5" opacity="0.85" />
        <circle cx="0" cy="0" r="72" fill="none" stroke="${accent}" stroke-width="2" />
        <ellipse cx="0" cy="0" rx="210" ry="64" transform="rotate(-24)" fill="none" stroke="${border}" stroke-width="1.5" />
        <circle cx="130" cy="-38" r="9" fill="${accent}" />
        <circle cx="-112" cy="72" r="6" fill="${accent}" />
        <line x1="-220" y1="0" x2="220" y2="0" stroke="${border}" stroke-width="1" />
        <line x1="0" y1="-220" x2="0" y2="220" stroke="${border}" stroke-width="1" />
      </g>
    `;
  }

  if (motif === "blueprint_nodes") {
    return `
      <g transform="translate(${cx}, ${cy}) scale(${scale})">
        <rect x="-175" y="-140" width="350" height="280" rx="16" fill="${accentSoft}" stroke="${border}" stroke-width="1.5" />
        <line x1="-175" y1="-60" x2="175" y2="-60" stroke="${border}" stroke-width="1" />
        <line x1="-175" y1="40" x2="175" y2="40" stroke="${border}" stroke-width="1" />
        <line x1="-55" y1="-140" x2="-55" y2="140" stroke="${border}" stroke-width="1" />
        <line x1="65" y1="-140" x2="65" y2="140" stroke="${border}" stroke-width="1" />
        <path d="M-120 -95 L-15 -10 L105 -80 L135 75" fill="none" stroke="${accent}" stroke-width="3" />
        <circle cx="-120" cy="-95" r="10" fill="${accent}" />
        <circle cx="-15" cy="-10" r="12" fill="${accent}" />
        <circle cx="105" cy="-80" r="10" fill="${accent}" />
        <circle cx="135" cy="75" r="10" fill="${accent}" />
      </g>
    `;
  }

  if (motif === "waveform_signal") {
    const heights = [44, 92, 138, 78, 168, 120, 62, 148, 102, 54, 124, 84];
    const bars = heights
      .map((h, idx) => {
        const x = -176 + idx * 32;
        const y = -h / 2;
        const fill = idx % 3 === 1 ? accent : accentSoft;
        return `<rect x="${x}" y="${y}" width="18" height="${h}" rx="9" fill="${fill}" stroke="${accent}" stroke-width="1" />`;
      })
      .join("\n");
    return `
      <g transform="translate(${cx}, ${cy}) scale(${scale})">
        <line x1="-200" y1="0" x2="200" y2="0" stroke="${border}" stroke-width="1.5" />
        ${bars}
      </g>
    `;
  }

  if (motif === "isometric_cube") {
    return `
      <g transform="translate(${cx}, ${cy}) scale(${scale})">
        <polygon points="0,-165 145,-82 0,0 -145,-82" fill="${accentSoft}" stroke="${accent}" stroke-width="2" />
        <polygon points="-145,-82 0,0 0,165 -145,82" fill="none" stroke="${border}" stroke-width="2" />
        <polygon points="145,-82 0,0 0,165 145,82" fill="${accentSoft}" stroke="${accent}" stroke-width="2" opacity="0.7" />
        <polygon points="0,-95 80,-50 0,-5 -80,-50" fill="${accent}" opacity="0.85" />
        <line x1="0" y1="-195" x2="0" y2="-165" stroke="${accent}" stroke-width="2" />
        <circle cx="0" cy="-200" r="6" fill="${accent}" />
      </g>
    `;
  }

  // bauhaus_stack default
  return `
    <g transform="translate(${cx}, ${cy}) scale(${scale})">
      <rect x="-150" y="-150" width="140" height="140" rx="12" fill="${accentSoft}" stroke="${accent}" stroke-width="2" />
      <circle cx="85" cy="-80" r="70" fill="none" stroke="${accent}" stroke-width="2.5" />
      <circle cx="85" cy="-80" r="24" fill="${accent}" />
      <rect x="-150" y="18" width="305" height="120" rx="12" fill="none" stroke="${border}" stroke-width="2" />
      <path d="M-115 110 L-45 45 L25 110 L95 45 L125 78" fill="none" stroke="${accent}" stroke-width="3" />
    </g>
  `;
}

export function buildPosterSvg(
  spec: PosterSpec,
  aspectRatio: PosterAspectRatio,
  style: PosterStyle,
  theme: PosterTheme,
): { svg: string; width: number; height: number } {
  const { width, height } = ASPECT_DIMENSIONS[aspectRatio];
  const palette = resolvePalette(style, theme);
  const pad = Math.round(width * 0.065);
  const isVertical = aspectRatio === "3:4";
  const isSquare = aspectRatio === "1:1";

  const headlineMaxChars = isVertical ? 22 : isSquare ? 24 : 26;
  const headlineLines = wrapLines(spec.headline, headlineMaxChars, 3);
  const subLines = wrapLines(spec.subheadline, isVertical ? 44 : 52, 3);

  const headlineFontSize = isVertical ? 76 : isSquare ? 70 : 68;
  const headlineLineHeight = Math.round(headlineFontSize * 1.12);
  const headlineStartY = isVertical ? 320 : isSquare ? 280 : 250;

  const subStartY = headlineStartY + headlineLines.length * headlineLineHeight + 28;
  const subLineHeight = 38;

  const motifCx = isVertical ? width * 0.5 : isSquare ? width * 0.72 : width * 0.76;
  const motifCy = isVertical ? height * 0.67 : isSquare ? height * 0.62 : height * 0.48;
  const motifScale = isVertical ? 1.1 : isSquare ? 0.85 : 1.0;

  const highlights = spec.highlights.slice(0, 3);
  const chipY = isVertical ? height - 210 : height - 165;

  const gridLines: string[] = [];
  const step = 80;
  for (let x = step; x < width; x += step) {
    gridLines.push(
      `<line x1="${x}" y1="0" x2="${x}" y2="${height}" stroke="${palette.border}" stroke-width="1" opacity="0.35" />`,
    );
  }
  for (let y = step; y < height; y += step) {
    gridLines.push(
      `<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="${palette.border}" stroke-width="1" opacity="0.35" />`,
    );
  }

  const headlineTextSvg = headlineLines
    .map(
      (line, idx) =>
        `<text x="${pad}" y="${headlineStartY + idx * headlineLineHeight}" font-family="'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif" font-size="${headlineFontSize}" font-weight="800" letter-spacing="-0.03em" fill="${palette.fg}">${escapeXml(line)}</text>`,
    )
    .join("\n");

  const subTextSvg = subLines
    .map(
      (line, idx) =>
        `<text x="${pad}" y="${subStartY + idx * subLineHeight}" font-family="'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif" font-size="27" font-weight="400" fill="${palette.muted}">${escapeXml(line)}</text>`,
    )
    .join("\n");

  let cursorX = pad;
  const chipsSvg = highlights
    .map((item) => {
      const label = item.slice(0, 26);
      const chipWidth = Math.max(150, label.length * 13 + 44);
      const svgChunk = `
        <g transform="translate(${cursorX}, ${chipY})">
          <rect x="0" y="0" width="${chipWidth}" height="44" rx="8" fill="${palette.bgSecondary}" stroke="${palette.border}" stroke-width="1.5" />
          <text x="20" y="28" font-family="'JetBrains Mono', 'Fira Code', monospace" font-size="16" font-weight="600" fill="${palette.fg}">${escapeXml(label)}</text>
        </g>
      `;
      cursorX += chipWidth + 14;
      if (cursorX > width - pad - 120) {
        return "";
      }
      return svgChunk;
    })
    .join("\n");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(spec.headline)}">
  <defs>
    <linearGradient id="posterBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${palette.bg}" />
      <stop offset="100%" stop-color="${palette.bgSecondary}" />
    </linearGradient>
    <radialGradient id="accentGlow" cx="75%" cy="35%" r="55%">
      <stop offset="0%" stop-color="${palette.accent}" stop-opacity="0.18" />
      <stop offset="100%" stop-color="${palette.bg}" stop-opacity="0" />
    </radialGradient>
  </defs>

  <rect width="${width}" height="${height}" fill="url(#posterBg)" />
  <rect width="${width}" height="${height}" fill="url(#accentGlow)" />
  <g>${gridLines.join("\n")}</g>

  <rect x="${pad - 24}" y="${pad - 24}" width="${width - (pad - 24) * 2}" height="${height - (pad - 24) * 2}" rx="20" fill="none" stroke="${palette.border}" stroke-width="1.5" />

  ${renderMotifSvg(spec.motif, motifCx, motifCy, motifScale, palette.accent, palette.border, palette.accentSoft)}

  <!-- Top eyebrow -->
  <g transform="translate(${pad}, ${pad + 34})">
    <rect x="0" y="-22" width="12" height="12" rx="2" fill="${palette.accent}" />
    <text x="24" y="-10" font-family="'JetBrains Mono', 'Fira Code', monospace" font-size="18" font-weight="700" letter-spacing="0.14em" fill="${palette.accent}">${escapeXml(spec.kicker.toUpperCase())}</text>
  </g>

  ${headlineTextSvg}
  ${subTextSvg}
  ${chipsSvg}

  <!-- Bottom rule & signature -->
  <line x1="${pad}" y1="${height - pad - 48}" x2="${width - pad}" y2="${height - pad - 48}" stroke="${palette.border}" stroke-width="1.5" />
  <text x="${pad}" y="${height - pad - 14}" font-family="'JetBrains Mono', 'Fira Code', monospace" font-size="17" font-weight="600" letter-spacing="0.08em" fill="${palette.muted}">${escapeXml(spec.footerTag.toUpperCase())}</text>
  <text x="${width - pad}" y="${height - pad - 14}" text-anchor="end" font-family="'JetBrains Mono', 'Fira Code', monospace" font-size="17" font-weight="600" fill="${palette.accent}">SAMUELSIMAO.DEV</text>
</svg>`;

  return { svg, width, height };
}

export async function generatePosterWithGemini(
  input: PosterInput,
  dbClient: SupabaseClient,
): Promise<GeneratedPosterResult> {
  const aspectRatio: PosterAspectRatio = input.aspectRatio ?? "16:9";
  const style: PosterStyle = input.style ?? "editorial_mono";
  const theme: PosterTheme = input.theme ?? "dark";

  const ai = getGeminiClient();
  const promptText = [
    `Cria a direção de arte e o texto editorial para um poster visual da plataforma de tecnologia de Samuel Simão.`,
    `Briefing do utilizador: ${input.prompt}`,
    input.title ? `Título preferencial: ${input.title}` : "",
    input.subtitle ? `Subtítulo sugerido: ${input.subtitle}` : "",
    input.badge ? `Categoria/Etiqueta: ${input.badge}` : "",
    `Formato: ${aspectRatio}, Estilo visual: ${style}, Tema: ${theme}.`,
    `Responde em português claro, direto e profissional, mantendo títulos curtos que encaixem bem em tipografia grande.`,
  ]
    .filter(Boolean)
    .join("\n");

  const response = await ai.models.generateContent({
    model: GEMINI_COPILOT_MODEL,
    contents: promptText,
    config: {
      systemInstruction:
        "És o diretor criativo editorial da plataforma Samuel Simão. Produz copy ultra-conciso e escolha geométrica adequada ao tema técnico, produto ou negócio.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          kicker: {
            type: Type.STRING,
            description: "Etiqueta curta de topo em 2 a 4 palavras (ex: ENGENHARIA · IA).",
          },
          headline: {
            type: Type.STRING,
            description: "Título principal impactante e curto (máximo 55 caracteres).",
          },
          subheadline: {
            type: Type.STRING,
            description: "Subtítulo editorial claro (máximo 120 caracteres).",
          },
          highlights: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "2 ou 3 tópicos curtos (máximo 24 caracteres cada).",
          },
          footerTag: {
            type: Type.STRING,
            description: "Assinatura de rodapé (ex: SAMUEL SIMÃO · LUANDA).",
          },
          motif: {
            type: Type.STRING,
            description:
              "Um destes valores exatos: grid_orbital, blueprint_nodes, bauhaus_stack, waveform_signal, isometric_cube",
          },
        },
        required: ["kicker", "headline", "subheadline", "highlights", "footerTag", "motif"],
      },
    },
  });

  const rawJson = (response.text ?? "{}").trim();
  const parsed = JSON.parse(rawJson) as Partial<PosterSpec>;

  const validMotifs: PosterSpec["motif"][] = [
    "grid_orbital",
    "blueprint_nodes",
    "bauhaus_stack",
    "waveform_signal",
    "isometric_cube",
  ];
  const motif = validMotifs.includes(parsed.motif as PosterSpec["motif"])
    ? (parsed.motif as PosterSpec["motif"])
    : "bauhaus_stack";

  const spec: PosterSpec = {
    kicker: (input.badge || parsed.kicker || "SAMUEL SIMÃO · PLATAFORMA").slice(0, 42),
    headline: (input.title || parsed.headline || input.prompt).slice(0, 72),
    subheadline: (input.subtitle || parsed.subheadline || "").slice(0, 150),
    highlights: Array.isArray(parsed.highlights)
      ? parsed.highlights.map((item) => String(item).slice(0, 26)).slice(0, 3)
      : ["Arquitetura", "Automação", "Produto"],
    footerTag: (parsed.footerTag || "SAMUEL SIMÃO · 2026").slice(0, 44),
    motif,
  };

  const { svg, width, height } = buildPosterSvg(spec, aspectRatio, style, theme);
  const svgBuffer = Buffer.from(svg, "utf8");
  const fileName = `poster-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.svg`;
  const objectPath = `posters/${fileName}`;

  let imageUrl = `data:image/svg+xml;base64,${svgBuffer.toString("base64")}`;
  let bucketUsed: string | null = null;
  let storedPath: string | null = null;

  for (const bucket of ["ai-posters", "post-resources"]) {
    const { error: uploadError } = await dbClient.storage
      .from(bucket)
      .upload(objectPath, svgBuffer, {
        contentType: "image/svg+xml",
        upsert: false,
      });

    if (!uploadError) {
      const { data: pub } = dbClient.storage.from(bucket).getPublicUrl(objectPath);
      if (pub?.publicUrl) {
        imageUrl = pub.publicUrl;
        bucketUsed = bucket;
        storedPath = objectPath;
        break;
      }
    }
  }

  return {
    imageUrl,
    storagePath: storedPath,
    bucket: bucketUsed,
    mimeType: "image/svg+xml",
    width,
    height,
    aspectRatio,
    style,
    theme,
    spec,
    svgMarkup: svg,
  };
}
