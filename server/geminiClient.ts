import { GoogleGenAI } from "@google/genai";
import { HttpError } from "./types.ts";

export const GEMINI_COPILOT_MODEL = "gemini-4-hydrogen";

export function hasGeminiApiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new HttpError(
      503,
      "GEMINI_API_KEY não configurada no servidor. Define-a em Settings > Secrets.",
    );
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}
