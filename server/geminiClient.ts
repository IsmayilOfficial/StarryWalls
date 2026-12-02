import { GoogleGenAI } from "@google/genai";

/**
 * Shared server-side Gemini client.
 * Reads GEMINI_API_KEY strictly from process.env so credentials never reach the browser.
 */
export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new GeminiConfigError(
      "Gemini API key is not configured yet. Please add GEMINI_API_KEY in Settings > Secrets."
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

export class GeminiConfigError extends Error {
  status = 400;
  constructor(message: string) {
    super(message);
    this.name = "GeminiConfigError";
  }
}
