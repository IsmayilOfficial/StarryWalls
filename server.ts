import "dotenv/config";
import express, { Request, Response, NextFunction } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { getDailyInspiration } from "./server/inspiration.ts";
import {
  validateAndFilterPrompt,
  validateDimensions,
  validateStylePreset,
} from "./server/safety.ts";
import {
  enhanceWallpaperPrompt,
  formatFriendlyGeminiError,
  generateSocialCaption,
  generateSurpriseIdea,
  generateWallpaper,
} from "./server/wallpaperService.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";

// Simple sliding-window rate limiter per IP for generation routes
const rateBucket = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 15;

function checkRateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || "local";
  const now = Date.now();
  const timestamps = (rateBucket.get(key) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (timestamps.length >= RATE_LIMIT_MAX) {
    res.status(429).json({
      error: "You are creating wallpapers very quickly. Please wait a few seconds before trying again.",
    });
    return;
  }
  timestamps.push(now);
  rateBucket.set(key, timestamps);
  next();
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    next();
  });

  app.use(express.json({ limit: "12mb" }));

  // Health probe
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "StarryWalls" });
  });

  // Internet-powered inspiration (Arles weather + season + Wikipedia daily theme)
  app.get("/api/inspiration", async (req, res) => {
    try {
      const refresh = req.query.refresh === "1";
      const data = await getDailyInspiration(refresh);
      res.json(data);
    } catch {
      res.status(502).json({ error: "Unable to fetch daily inspiration right now." });
    }
  });

  // Poetic "Surprise me" prompt generator
  app.post("/api/surprise", checkRateLimit, async (req, res) => {
    try {
      const stylePreset = validateStylePreset(req.body?.stylePreset);
      const blendInspiration = Boolean(req.body?.blendInspiration);
      const inspiration = blendInspiration ? await getDailyInspiration() : null;
      const prompt = await generateSurpriseIdea(stylePreset, inspiration);
      res.json({ prompt, inspiration });
    } catch (err) {
      const { status, message } = formatFriendlyGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Auto-generated social caption endpoint
  app.post("/api/social-caption", checkRateLimit, async (req, res) => {
    const promptCheck = validateAndFilterPrompt(req.body?.prompt);
    if (!promptCheck.ok || !promptCheck.sanitizedPrompt) {
      res.status(400).json({ error: promptCheck.error });
      return;
    }
    const dimCheck = validateDimensions(req.body?.targetWidth ?? 1920, req.body?.targetHeight ?? 1080);
    if (!dimCheck.ok || !dimCheck.width || !dimCheck.height) {
      res.status(400).json({ error: dimCheck.error });
      return;
    }
    const stylePreset = validateStylePreset(req.body?.stylePreset);
    const title =
      typeof req.body?.title === "string" && req.body.title.trim()
        ? req.body.title.trim().slice(0, 80)
        : "Starlit Study";

    try {
      const caption = await generateSocialCaption({
        title,
        prompt: promptCheck.sanitizedPrompt,
        stylePreset,
        targetWidth: dimCheck.width,
        targetHeight: dimCheck.height,
      });
      res.json({ caption });
    } catch (err) {
      const { status, message } = formatFriendlyGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Auto-enhance prompt preview endpoint
  app.post("/api/enhance-prompt", checkRateLimit, async (req, res) => {
    const promptCheck = validateAndFilterPrompt(req.body?.prompt);
    if (!promptCheck.ok || !promptCheck.sanitizedPrompt) {
      res.status(400).json({ error: promptCheck.error });
      return;
    }

    const dimCheck = validateDimensions(req.body?.targetWidth ?? 1920, req.body?.targetHeight ?? 1080);
    if (!dimCheck.ok || !dimCheck.width || !dimCheck.height) {
      res.status(400).json({ error: dimCheck.error });
      return;
    }

    const stylePreset = validateStylePreset(req.body?.stylePreset);
    const deviceCategory =
      req.body?.deviceCategory === "android" || req.body?.deviceCategory === "custom"
        ? req.body.deviceCategory
        : "windows";
    const blendInspiration = Boolean(req.body?.blendInspiration);

    try {
      const inspiration = blendInspiration ? await getDailyInspiration() : null;
      const result = await enhanceWallpaperPrompt({
        prompt: promptCheck.sanitizedPrompt,
        stylePreset,
        deviceCategory,
        targetWidth: dimCheck.width,
        targetHeight: dimCheck.height,
        inspiration,
        blendInspiration,
      });
      res.json({ ...result, inspiration });
    } catch (err) {
      const { status, message } = formatFriendlyGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Main wallpaper generation & variation endpoint
  app.post("/api/generate-wallpaper", checkRateLimit, async (req, res) => {
    const promptCheck = validateAndFilterPrompt(req.body?.prompt);
    if (!promptCheck.ok || !promptCheck.sanitizedPrompt) {
      res.status(400).json({ error: promptCheck.error });
      return;
    }

    const dimCheck = validateDimensions(req.body?.targetWidth ?? 1920, req.body?.targetHeight ?? 1080);
    if (!dimCheck.ok || !dimCheck.width || !dimCheck.height) {
      res.status(400).json({ error: dimCheck.error });
      return;
    }

    const stylePreset = validateStylePreset(req.body?.stylePreset);
    const deviceCategory =
      req.body?.deviceCategory === "android" || req.body?.deviceCategory === "custom"
        ? req.body.deviceCategory
        : "windows";
    const autoEnhance = req.body?.autoEnhance !== false;
    const blendInspiration = Boolean(req.body?.blendInspiration);
    const highResolutionMode = Boolean(req.body?.highResolutionMode);

    let referenceImageBase64: string | undefined;
    let referenceMimeType: string | undefined;
    if (typeof req.body?.referenceDataUrl === "string" && req.body.referenceDataUrl.startsWith("data:image/")) {
      const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
        req.body.referenceDataUrl
      );
      if (match) {
        referenceMimeType = match[1];
        referenceImageBase64 = match[2];
      }
    }

    const variationNote =
      typeof req.body?.variationNote === "string" ? req.body.variationNote.slice(0, 240) : undefined;

    try {
      const inspiration = blendInspiration ? await getDailyInspiration() : null;
      const result = await generateWallpaper({
        prompt: promptCheck.sanitizedPrompt,
        stylePreset,
        deviceCategory,
        targetWidth: dimCheck.width,
        targetHeight: dimCheck.height,
        autoEnhance,
        blendInspiration,
        inspiration,
        highResolutionMode,
        referenceImageBase64,
        referenceMimeType,
        variationNote,
      });

      res.json({
        ...result,
        inspiration,
      });
    } catch (err) {
      const { status, message } = formatFriendlyGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`StarryWalls server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start StarryWalls server:", err);
  process.exit(1);
});
