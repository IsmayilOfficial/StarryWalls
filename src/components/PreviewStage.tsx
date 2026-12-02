import { useEffect, useRef, useState } from "react";
import {
  Download,
  Heart,
  Layers,
  Maximize2,
  Monitor,
  RefreshCw,
  Smartphone,
  Sparkles,
} from "lucide-react";
import {
  buildSafeFilename,
  exportWallpaperBlob,
  renderProcessedCanvas,
  triggerBlobDownload,
} from "../services/imageProcessor";
import {
  ExportFormat,
  PostProcessSettings,
  WallpaperItem,
} from "../types/wallpaper";

interface PreviewStageProps {
  wallpaper: WallpaperItem;
  targetWidth: number;
  targetHeight: number;
  postProcess: PostProcessSettings;
  isGenerating: boolean;
  onToggleFavorite: (id: string) => void;
  onRegenerate: () => void;
  onCreateVariation: () => void;
  onOpenSetup: () => void;
  onOpenLightbox: () => void;
}

export function PreviewStage({
  wallpaper,
  targetWidth,
  targetHeight,
  postProcess,
  isGenerating,
  onToggleFavorite,
  onRegenerate,
  onCreateVariation,
  onOpenSetup,
  onOpenLightbox,
}: PreviewStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);

  const isPortrait = targetHeight > targetWidth;
  const aspectRatioCss = `${targetWidth} / ${targetHeight}`;

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;

    setRenderError(null);
    renderProcessedCanvas(
      canvas,
      wallpaper.imageUrl,
      targetWidth,
      targetHeight,
      postProcess,
      1440
    ).catch((err) => {
      if (!cancelled) {
        setRenderError(err instanceof Error ? err.message : "Could not render wallpaper.");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    wallpaper.imageUrl,
    targetWidth,
    targetHeight,
    postProcess.blurPx,
    postProcess.dimPercent,
    postProcess.vignette,
    postProcess.focalX,
    postProcess.focalY,
  ]);

  async function handleDownload(format: ExportFormat) {
    setExportingFormat(format);
    try {
      const blob = await exportWallpaperBlob(
        wallpaper.imageUrl,
        targetWidth,
        targetHeight,
        postProcess,
        format
      );
      const filename = buildSafeFilename(wallpaper.title, targetWidth, targetHeight, format);
      triggerBlobDownload(blob, filename);
    } finally {
      setExportingFormat(null);
    }
  }

  return (
    <section
      aria-label="Wallpaper preview stage"
      className="flex flex-col gap-5 rounded-2xl border border-slate-200 dark:border-blue-300/15 bg-white/80 dark:bg-[#0c1738]/85 p-4 sm:p-6 shadow-sm"
    >
      {/* Framed Canvas Viewport */}
      <div className="relative flex min-h-[380px] sm:min-h-[480px] lg:min-h-[540px] w-full items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 dark:border-blue-300/12 bg-slate-100 dark:bg-[#050b1d] p-4 sm:p-8 brush-texture">
        {/* Subtle decorative corner starlight details */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute top-4 left-4 h-3.5 w-3.5 text-amber-500/40 dark:text-amber-300/35"
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2z" />
        </svg>
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute bottom-4 right-5 h-3 w-3 text-blue-600/30 dark:text-amber-200/25"
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2z" />
        </svg>

        {/* Aspect-locked wallpaper frame */}
        <div
          style={{ aspectRatio: aspectRatioCss }}
          className={`relative overflow-hidden shadow-2xl transition-transform duration-200 ${
            isPortrait
              ? "h-[430px] sm:h-[500px] max-w-full rounded-[28px] ring-4 ring-slate-900/85 dark:ring-slate-800"
              : "w-full max-w-[820px] max-h-[500px] rounded-xl ring-1 ring-slate-900/15 dark:ring-blue-200/20"
          }`}
        >
          {renderError ? (
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0f1f4d] to-[#081028] p-6 text-center text-slate-200">
              <Sparkles className="mb-2 h-6 w-6 text-amber-400" />
              <p className="text-sm font-medium">{wallpaper.title}</p>
              <p className="mt-1 text-xs text-slate-400">{renderError}</p>
            </div>
          ) : (
            <canvas
              ref={canvasRef}
              className="h-full w-full object-cover block"
              aria-label={`Preview of ${wallpaper.title}`}
            />
          )}

          {/* Android Safe-Zone Guide Overlay (Clock + Middle Subject Safe Box + Bottom Nav) */}
          {isPortrait && postProcess.showSafeZoneOverlay && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4 text-white"
            >
              {/* Top 22% Lockscreen Clock Zone */}
              <div className="flex flex-col items-center pt-3 drop-shadow-md">
                <span className="text-[10px] tracking-widest uppercase text-white/75 font-medium">
                  Clock Zone
                </span>
                <span className="font-mono-spec text-3xl font-semibold tracking-tight text-white/95">
                  09:41
                </span>
                <span className="text-[11px] text-white/80">Wed, Dec 2</span>
              </div>

              {/* Middle 55% Subject Safe Area */}
              <div className="mx-1 my-2 flex-1 rounded-xl border border-dashed border-amber-300/65 bg-amber-300/[0.03] flex items-end justify-center pb-2">
                <span className="text-[10px] font-medium tracking-wide text-amber-200/90 drop-shadow">
                  Subject Safe Zone
                </span>
              </div>

              {/* Bottom 16% Android Nav / Dock Zone */}
              <div className="flex flex-col items-center gap-2 pb-1">
                <div className="grid grid-cols-4 gap-3 opacity-80">
                  <span className="h-5 w-5 rounded-md bg-white/25 backdrop-blur-sm" />
                  <span className="h-5 w-5 rounded-md bg-white/25 backdrop-blur-sm" />
                  <span className="h-5 w-5 rounded-md bg-white/25 backdrop-blur-sm" />
                  <span className="h-5 w-5 rounded-md bg-white/25 backdrop-blur-sm" />
                </div>
                <div className="h-1 w-16 rounded-full bg-white/70" />
              </div>
            </div>
          )}

          {/* Loading overlay during active AI generation */}
          {isGenerating && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#071029]/75 backdrop-blur-sm text-center px-6">
              <div className="h-10 w-10 rounded-full border-2 border-amber-400/30 border-t-amber-400 animate-spin" />
              <p className="mt-4 font-display text-lg font-semibold text-amber-100">
                Painting your sky...
              </p>
              <p className="mt-1 text-xs text-blue-200/85">
                Composing brushwork, lighting, and exact device framing
              </p>
            </div>
          )}

          {/* Quick Fullscreen button */}
          <button
            type="button"
            onClick={onOpenLightbox}
            aria-label="Inspect wallpaper fullscreen"
            className="absolute top-3 right-3 rounded-lg bg-slate-950/60 p-2 text-white/90 hover:bg-slate-950/85 transition-colors backdrop-blur-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Artwork Metadata + Primary Preview Actions */}
      <div className="flex flex-col gap-4 border-t border-slate-200/70 dark:border-blue-300/10 pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-amber-50 truncate">
              {wallpaper.title}
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-blue-200/75">
              <span>{wallpaper.stylePreset}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-spec">
                {targetWidth} × {targetHeight} px
              </span>
              {postProcess.blurPx > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Blur {postProcess.blurPx}px</span>
                </>
              )}
              {postProcess.dimPercent > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Dim {postProcess.dimPercent}%</span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleFavorite(wallpaper.id)}
              aria-pressed={wallpaper.favorite}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                wallpaper.favorite
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : "border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#111f48] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#17295e]"
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${wallpaper.favorite ? "fill-current" : ""}`} />
              <span>{wallpaper.favorite ? "Favorited" : "Favorite"}</span>
            </button>

            <button
              type="button"
              onClick={onCreateVariation}
              disabled={isGenerating}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#111f48] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#17295e] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Variation</span>
            </button>

            <button
              type="button"
              onClick={onRegenerate}
              disabled={isGenerating}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#111f48] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#17295e] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Regenerate</span>
            </button>
          </div>
        </div>

        {/* Download & Set as Wallpaper Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-[#09122e] border border-slate-200/80 dark:border-blue-300/12 px-3.5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-blue-200/80 mr-1">
              Download exact {targetWidth}×{targetHeight}:
            </span>
            {(["png", "jpeg", "webp"] as ExportFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                disabled={exportingFormat !== null}
                onClick={() => handleDownload(fmt)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-blue-300/20 bg-white dark:bg-[#13224f] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-amber-500/60 dark:hover:border-amber-400/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <Download className="h-3.5 w-3.5 text-blue-700 dark:text-amber-400" />
                <span>{exportingFormat === fmt ? "Saving..." : fmt === "jpeg" ? "JPG" : fmt.toUpperCase()}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenSetup}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-900 dark:bg-amber-400 px-4 py-2 text-xs font-semibold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            {isPortrait ? (
              <Smartphone className="h-3.5 w-3.5" />
            ) : (
              <Monitor className="h-3.5 w-3.5" />
            )}
            <span>Set as Wallpaper</span>
          </button>
        </div>

        {/* Prompt provenance */}
        <p className="text-xs leading-relaxed text-slate-500 dark:text-blue-200/65 line-clamp-2">
          {wallpaper.enhancedPrompt}
        </p>
      </div>
    </section>
  );
}
