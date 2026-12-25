import "dotenv/config";
import crypto from "crypto";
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
  generateWallpaperTags,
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
    const autoTag = req.body?.autoTag !== false;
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
    const recomposeForDevice = Boolean(req.body?.recomposeForDevice);
    const restyleFromPhoto = Boolean(req.body?.restyleFromPhoto);
    const photoFilename =
      typeof req.body?.photoFilename === "string" ? req.body.photoFilename.trim().slice(0, 100) : undefined;
    const sourceTitle =
      typeof req.body?.sourceTitle === "string" ? req.body.sourceTitle.trim().slice(0, 80) : undefined;

    try {
      const inspiration = blendInspiration ? await getDailyInspiration() : null;
      const result = await generateWallpaper({
        prompt: promptCheck.sanitizedPrompt,
        stylePreset,
        deviceCategory,
        targetWidth: dimCheck.width,
        targetHeight: dimCheck.height,
        autoEnhance,
        autoTag,
        blendInspiration,
        inspiration,
        highResolutionMode,
        referenceImageBase64,
        referenceMimeType,
        variationNote,
        recomposeForDevice,
        sourceTitle,
        restyleFromPhoto,
        photoFilename,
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

  // AI-powered Auto-Tag endpoint analyzing prompt and wallpaper visual content
  app.post("/api/auto-tag", checkRateLimit, async (req, res) => {
    const rawPrompt =
      typeof req.body?.prompt === "string" && req.body.prompt.trim().length >= 2
        ? req.body.prompt
        : typeof req.body?.enhancedPrompt === "string" && req.body.enhancedPrompt.trim().length >= 2
          ? req.body.enhancedPrompt
          : typeof req.body?.title === "string"
            ? req.body.title
            : "";

    const promptCheck = validateAndFilterPrompt(rawPrompt);
    if (!promptCheck.ok || !promptCheck.sanitizedPrompt) {
      res.status(400).json({ error: promptCheck.error });
      return;
    }

    const stylePreset = validateStylePreset(req.body?.stylePreset);
    const deviceCategory =
      req.body?.deviceCategory === "android" || req.body?.deviceCategory === "custom"
        ? req.body.deviceCategory
        : "windows";
    const title =
      typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 80) : undefined;
    const enhancedPrompt =
      typeof req.body?.enhancedPrompt === "string"
        ? req.body.enhancedPrompt.trim().slice(0, 800)
        : undefined;
    const palette = Array.isArray(req.body?.palette)
      ? req.body.palette
          .filter((c: unknown): c is string => typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c))
          .slice(0, 5)
      : undefined;

    let imageDataUrl: string | undefined;
    if (
      typeof req.body?.imageDataUrl === "string" &&
      /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(req.body.imageDataUrl) &&
      req.body.imageDataUrl.length <= 10_000_000
    ) {
      imageDataUrl = req.body.imageDataUrl;
    }

    try {
      const tags = await generateWallpaperTags({
        title,
        prompt: promptCheck.sanitizedPrompt,
        enhancedPrompt,
        stylePreset,
        deviceCategory,
        palette,
        imageDataUrl,
      });
      res.json({ tags });
    } catch (err) {
      const { status, message } = formatFriendlyGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Share wallpaper metadata & artwork preview to a user-provided Discord webhook
  const ALLOWED_DISCORD_HOSTS = new Set([
    "discord.com",
    "discordapp.com",
    "canary.discord.com",
    "ptb.discord.com",
  ]);
  const DISCORD_PATH_RE =
    /^\/api\/(?:v\d+\/)?webhooks\/\d{17,22}\/[A-Za-z0-9_-]{20,120}\/?$/;

  app.post("/api/share-discord", checkRateLimit, async (req, res) => {
    const rawWebhook =
      typeof req.body?.webhookUrl === "string" ? req.body.webhookUrl.trim() : "";

    let parsedWebhook: URL;
    try {
      parsedWebhook = new URL(rawWebhook);
    } catch {
      res.status(400).json({ error: "Please enter a valid Discord webhook URL." });
      return;
    }

    if (
      parsedWebhook.protocol !== "https:" ||
      !ALLOWED_DISCORD_HOSTS.has(parsedWebhook.hostname.toLowerCase()) ||
      !DISCORD_PATH_RE.test(parsedWebhook.pathname)
    ) {
      res.status(400).json({
        error:
          "Webhook URL must be an https://discord.com/api/webhooks/... endpoint.",
      });
      return;
    }

    const dimCheck = validateDimensions(
      req.body?.targetWidth ?? 1920,
      req.body?.targetHeight ?? 1080
    );
    if (!dimCheck.ok || !dimCheck.width || !dimCheck.height) {
      res.status(400).json({ error: dimCheck.error });
      return;
    }

    const stylePreset = validateStylePreset(req.body?.stylePreset);
    const title =
      typeof req.body?.title === "string" && req.body.title.trim()
        ? req.body.title.trim().slice(0, 80)
        : "Starlit Study";
    const promptText =
      typeof req.body?.prompt === "string" ? req.body.prompt.trim().slice(0, 500) : "";
    const captionText =
      typeof req.body?.caption === "string" ? req.body.caption.trim().slice(0, 600) : "";

    const paletteHexes = Array.isArray(req.body?.palette)
      ? req.body.palette
          .filter((c: unknown): c is string => typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c))
          .slice(0, 5)
      : [];

    let safeCloudUrl: string | undefined;
    if (typeof req.body?.cloudUrl === "string" && req.body.cloudUrl.trim()) {
      try {
        const parsedPublic = new URL(req.body.cloudUrl.trim());
        if (parsedPublic.protocol === "https:" || parsedPublic.protocol === "http:") {
          safeCloudUrl = parsedPublic.toString();
        }
      } catch {
        safeCloudUrl = undefined;
      }
    }

    const accentColorHex = paletteHexes[0] ?? "#F2B705";
    const accentColorInt = Number.parseInt(accentColorHex.slice(1), 16) || 0xf2b705;

    const embedFields: Array<{ name: string; value: string; inline?: boolean }> = [
      { name: "Style", value: stylePreset, inline: true },
      {
        name: "Resolution",
        value: `${dimCheck.width} × ${dimCheck.height} px`,
        inline: true,
      },
    ];

    if (paletteHexes.length > 0) {
      embedFields.push({
        name: "Palette",
        value: paletteHexes.map((h: string) => `\`${h}\``).join(" · "),
        inline: false,
      });
    }

    if (promptText) {
      embedFields.push({
        name: "Prompt",
        value: promptText,
        inline: false,
      });
    }

    if (safeCloudUrl) {
      embedFields.push({
        name: "Permanent Share Link",
        value: `[Open in StarryWalls](${safeCloudUrl})`,
        inline: false,
      });
    }

    let attachmentBuffer: Buffer | null = null;
    let attachmentMime = "image/png";
    let attachmentExt = "png";

    if (typeof req.body?.imageDataUrl === "string") {
      const match = /^data:(image\/(png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
        req.body.imageDataUrl
      );
      if (match) {
        const buf = Buffer.from(match[3], "base64");
        if (buf.byteLength > 0 && buf.byteLength <= 7_500_000) {
          attachmentBuffer = buf;
          attachmentMime = match[1];
          attachmentExt = match[2] === "jpeg" ? "jpg" : match[2];
        }
      }
    }

    const attachmentFilename = `starrywalls.${attachmentExt}`;
    const embedPayload: Record<string, unknown> = {
      title,
      description: captionText || `Composed in ${stylePreset} via StarryWalls Atelier.`,
      color: accentColorInt,
      fields: embedFields,
      footer: { text: "StarryWalls Atelier" },
      timestamp: new Date().toISOString(),
    };
    if (safeCloudUrl) {
      embedPayload.url = safeCloudUrl;
    }
    if (attachmentBuffer) {
      embedPayload.image = { url: `attachment://${attachmentFilename}` };
    }

    const discordBody = {
      username: "StarryWalls Atelier",
      content: safeCloudUrl
        ? `New **StarryWalls** wallpaper shared: **${title}** — ${safeCloudUrl}`
        : `New **StarryWalls** wallpaper shared: **${title}**`,
      embeds: [embedPayload],
    };

    try {
      let discordRes: globalThis.Response;
      if (attachmentBuffer) {
        const form = new FormData();
        form.append("payload_json", JSON.stringify(discordBody));
        form.append(
          "files[0]",
          new Blob([new Uint8Array(attachmentBuffer)], { type: attachmentMime }),
          attachmentFilename
        );
        discordRes = await fetch(parsedWebhook.toString(), {
          method: "POST",
          body: form,
        });
      } else {
        discordRes = await fetch(parsedWebhook.toString(), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(discordBody),
        });
      }

      if (!discordRes.ok) {
        if (discordRes.status === 404 || discordRes.status === 401) {
          res.status(400).json({
            error: "Discord rejected this webhook URL. Please verify the webhook exists.",
          });
          return;
        }
        if (discordRes.status === 429) {
          res.status(429).json({
            error: "Discord webhook rate limit reached. Please wait a few seconds.",
          });
          return;
        }
        res.status(502).json({
          error: `Discord returned HTTP ${discordRes.status}. Check your webhook permissions.`,
        });
        return;
      }

      res.json({ ok: true, attachedImage: Boolean(attachmentBuffer) });
    } catch {
      res.status(502).json({
        error: "Unable to reach Discord right now. Please try again shortly.",
      });
    }
  });

  // Short-lived image staging cache so Pinterest Pin URLs can reference a real HTTPS image URL
  const PIN_MEDIA_TTL_MS = 30 * 60 * 1000;
  const MAX_PIN_MEDIA_ITEMS = 40;
  const pinMediaCache = new Map<
    string,
    { buffer: Buffer; mime: string; expiresAt: number }
  >();

  function prunePinMediaCache() {
    const now = Date.now();
    for (const [key, entry] of pinMediaCache.entries()) {
      if (entry.expiresAt <= now) {
        pinMediaCache.delete(key);
      }
    }
    while (pinMediaCache.size >= MAX_PIN_MEDIA_ITEMS) {
      const oldestKey = pinMediaCache.keys().next().value;
      if (!oldestKey) break;
      pinMediaCache.delete(oldestKey);
    }
  }

  app.post("/api/pin-media", checkRateLimit, (req, res) => {
    const raw = req.body?.imageDataUrl;
    if (typeof raw !== "string") {
      res.status(400).json({ error: "Missing image data for Pinterest staging." });
      return;
    }

    const match = /^data:(image\/(png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(raw);
    if (!match) {
      res.status(400).json({ error: "Unsupported image format for Pinterest staging." });
      return;
    }

    const buffer = Buffer.from(match[3], "base64");
    if (buffer.byteLength === 0 || buffer.byteLength > 5_000_000) {
      res.status(400).json({ error: "Staged Pinterest image must be under 5 MB." });
      return;
    }

    prunePinMediaCache();
    const ext = match[2] === "jpeg" ? "jpg" : match[2];
    const token = `pin-${crypto.randomBytes(9).toString("hex")}.${ext}`;
    pinMediaCache.set(token, {
      buffer,
      mime: match[1],
      expiresAt: Date.now() + PIN_MEDIA_TTL_MS,
    });

    res.json({ mediaPath: `/api/pin-media/${token}` });
  });

  app.get("/api/pin-media/:filename", (req, res) => {
    const filename = req.params.filename;
    if (!/^pin-[a-f0-9]{18}\.(png|jpg|webp)$/.test(filename)) {
      res.status(404).end();
      return;
    }
    const entry = pinMediaCache.get(filename);
    if (!entry || entry.expiresAt <= Date.now()) {
      if (entry) pinMediaCache.delete(filename);
      res.status(404).end();
      return;
    }

    res.setHeader("Content-Type", entry.mime);
    res.setHeader("Cache-Control", "public, max-age=1800");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.send(entry.buffer);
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
