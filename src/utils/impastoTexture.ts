/**
 * Synthesizes and caches a high-resolution (1024x1024) tileable oil-paint impasto
 * brushstroke & woven linen canvas relief map for the PreviewStage Impasto Preview mode.
 */

let cachedImpastoDataUrl: string | null = null;

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function getImpastoTextureDataUrl(): string {
  if (cachedImpastoDataUrl) return cachedImpastoDataUrl;
  if (typeof document === "undefined") return "";

  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  // Neutral 50% gray base for overlay / soft-light blending
  ctx.fillStyle = "rgb(128, 128, 128)";
  ctx.fillRect(0, 0, size, size);

  const rand = seededRandom(188906);

  // 1. Fine woven artist linen canvas threads
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 4) {
    const warpAlpha = 0.05 + rand() * 0.04;
    ctx.strokeStyle = i % 8 === 0 ? `rgba(255,255,255,${warpAlpha})` : `rgba(0,0,0,${warpAlpha})`;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    const weftAlpha = 0.045 + rand() * 0.04;
    ctx.strokeStyle = i % 8 === 0 ? `rgba(255,255,255,${weftAlpha})` : `rgba(0,0,0,${weftAlpha})`;
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // 2. Sculpted Van Gogh-style directional impasto brushstrokes (seamless wrapping)
  const strokeCount = 460;
  for (let i = 0; i < strokeCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 34 + rand() * 72;
    const width = 4 + rand() * 11;
    // Swirling flow angle across the canvas
    const flowAngle =
      Math.sin((x / size) * Math.PI * 2) * 0.55 +
      Math.cos((y / size) * Math.PI * 2) * 0.45 +
      (rand() - 0.5) * 0.35;

    const dx = Math.cos(flowAngle) * len;
    const dy = Math.sin(flowAngle) * len;
    const cx = x + dx * 0.5 + (rand() - 0.5) * 18;
    const cy = y + dy * 0.5 + (rand() - 0.5) * 18;

    const drawRidge = (ox: number, oy: number) => {
      ctx.lineCap = "round";

      // Shadow trough (bottom-right of paint ridge)
      ctx.lineWidth = width;
      ctx.strokeStyle = `rgba(18, 22, 34, ${(0.16 + rand() * 0.14).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(x + ox + 1.8, y + oy + 2.2);
      ctx.quadraticCurveTo(cx + ox + 1.8, cy + oy + 2.2, x + dx + ox + 1.8, y + dy + oy + 2.2);
      ctx.stroke();

      // Main paint body
      ctx.lineWidth = width * 0.85;
      ctx.strokeStyle = `rgba(136, 138, 142, 0.25)`;
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy);
      ctx.quadraticCurveTo(cx + ox, cy + oy, x + dx + ox, y + dy + oy);
      ctx.stroke();

      // Raking-light specular highlight crest (top-left of paint ridge)
      ctx.lineWidth = Math.max(1.5, width * 0.34);
      ctx.strokeStyle = `rgba(255, 250, 236, ${(0.22 + rand() * 0.18).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(x + ox - 1.2, y + oy - 1.4);
      ctx.quadraticCurveTo(cx + ox - 1.2, cy + oy - 1.4, x + dx + ox - 1.2, y + dy + oy - 1.4);
      ctx.stroke();

      // Fine bristle striations inside the ridge
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(255, 255, 255, 0.14)`;
      ctx.beginPath();
      ctx.moveTo(x + ox + 0.5, y + oy - 0.5);
      ctx.quadraticCurveTo(cx + ox + 0.5, cy + oy - 0.5, x + dx + ox + 0.5, y + dy + oy - 0.5);
      ctx.stroke();
    };

    // Draw wrapped copies near edges so the 1024x1024 map tiles seamlessly
    const offsetsX = x < 110 ? [0, size] : x > size - 110 ? [0, -size] : [0];
    const offsetsY = y < 110 ? [0, size] : y > size - 110 ? [0, -size] : [0];
    for (const ox of offsetsX) {
      for (const oy of offsetsY) {
        drawRidge(ox, oy);
      }
    }
  }

  cachedImpastoDataUrl = canvas.toDataURL("image/png");
  return cachedImpastoDataUrl;
}
