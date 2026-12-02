import { useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Globe,
  Palette,
  Sparkles,
} from "lucide-react";
import { DEFAULT_POST_PROCESS } from "../constants/presets";
import {
  buildSafeFilename,
  exportWallpaperBlob,
  triggerBlobDownload,
} from "../services/imageProcessor";
import { ExportFormat, WallpaperItem } from "../types/wallpaper";

interface PublicShareViewProps {
  wallpaper: WallpaperItem | null;
  isLoading: boolean;
  errorMessage: string | null;
  onRemixInStudio: (item: WallpaperItem) => void;
  onBackToStudio: () => void;
}

export function PublicShareView({
  wallpaper,
  isLoading,
  errorMessage,
  onRemixInStudio,
  onBackToStudio,
}: PublicShareViewProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);

  async function handleCopyLink() {
    if (!wallpaper?.cloudUrl) return;
    await navigator.clipboard.writeText(wallpaper.cloudUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 1800);
  }

  async function handleCopyHex(hex: string) {
    await navigator.clipboard.writeText(hex);
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex((curr) => (curr === hex ? null : curr)), 1600);
  }

  async function handleDownload(format: ExportFormat) {
    if (!wallpaper) return;
    setExporting(format);
    try {
      const blob = await exportWallpaperBlob(
        wallpaper.imageUrl,
        wallpaper.targetWidth,
        wallpaper.targetHeight,
        DEFAULT_POST_PROCESS,
        format
      );
      triggerBlobDownload(
        blob,
        buildSafeFilename(
          wallpaper.title,
          wallpaper.targetWidth,
          wallpaper.targetHeight,
          format
        )
      );
    } finally {
      setExporting(null);
    }
  }

  if (isLoading) {
    return (
      <section className="mx-auto max-w-[1040px] px-4 py-14 sm:px-6">
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 dark:border-blue-300/15 bg-white/85 dark:bg-[#0c1738]/85 p-12 text-center shadow-sm">
          <div className="h-9 w-9 rounded-full border-2 border-amber-400/30 border-t-amber-400 animate-spin" />
          <p className="mt-4 font-display text-lg font-semibold text-slate-900 dark:text-amber-100">
            Loading shared wallpaper...
          </p>
        </div>
      </section>
    );
  }

  if (errorMessage || !wallpaper) {
    return (
      <section className="mx-auto max-w-[720px] px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-slate-200 dark:border-blue-300/20 bg-white/90 dark:bg-[#0c1738]/90 p-8 text-center shadow-sm">
          <Globe className="mx-auto h-8 w-8 text-amber-500 dark:text-amber-400" />
          <h1 className="mt-3 font-display text-2xl font-bold text-slate-900 dark:text-amber-50">
            Shared Wallpaper Not Found
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-blue-200/75">
            {errorMessage ||
              "This permanent wallpaper link may have been removed or is no longer public."}
          </p>
          <button
            type="button"
            onClick={onBackToStudio}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-900 dark:bg-amber-400 px-4 py-2.5 text-xs font-bold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Open StarryWalls Studio</span>
          </button>
        </div>
      </section>
    );
  }

  const isPortrait = wallpaper.targetHeight > wallpaper.targetWidth;

  return (
    <section className="mx-auto max-w-[1160px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToStudio}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-900 dark:text-amber-300 hover:underline cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Atelier</span>
        </button>

        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-blue-200/75">
          <Globe className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
          <span>Public Cloud-Synced Wallpaper</span>
        </span>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-blue-300/15 bg-white/90 dark:bg-[#0c1738]/90 p-5 sm:p-6 shadow-sm flex flex-col gap-5">
        <div className="flex min-h-[340px] sm:min-h-[440px] w-full items-center justify-center rounded-xl border border-slate-200/80 dark:border-blue-300/12 bg-slate-100 dark:bg-[#050b1d] p-4 sm:p-8 brush-texture">
          <div
            style={{ aspectRatio: `${wallpaper.targetWidth} / ${wallpaper.targetHeight}` }}
            className={`overflow-hidden shadow-2xl ${
              isPortrait
                ? "h-[420px] sm:h-[480px] max-w-full rounded-[28px] ring-4 ring-slate-900/85 dark:ring-slate-800"
                : "w-full max-w-[780px] max-h-[480px] rounded-xl ring-1 ring-slate-900/15 dark:ring-blue-200/20"
            }`}
          >
            <img
              src={wallpaper.imageUrl}
              alt={wallpaper.title}
              className="h-full w-full object-cover block"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-start justify-between gap-4 border-t border-slate-200/70 dark:border-blue-300/10 pt-4">
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-amber-50">
              {wallpaper.title}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-600 dark:text-blue-200/75">
              <span>{wallpaper.stylePreset}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-spec">
                {wallpaper.targetWidth} × {wallpaper.targetHeight} px
              </span>
              {wallpaper.cloudShareId && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-spec">ID: {wallpaper.cloudShareId}</span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {wallpaper.cloudUrl && (
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#111f48] px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#17295e] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedUrl ? (
                  <Check className="h-3.5 w-3.5 text-amber-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-blue-700 dark:text-amber-400" />
                )}
                <span>{copiedUrl ? "Link Copied" : "Copy Permanent Link"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onRemixInStudio(wallpaper)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 dark:bg-amber-400 px-4 py-2 text-xs font-bold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Remix in Studio</span>
            </button>
          </div>
        </div>

        {/* Download options */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-blue-300/12 bg-slate-50 dark:bg-[#09122e] px-3.5 py-3">
          <span className="text-xs font-medium text-slate-600 dark:text-blue-200/80">
            Download exact {wallpaper.targetWidth}×{wallpaper.targetHeight}:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {(["png", "jpeg", "webp"] as ExportFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                disabled={exporting !== null}
                onClick={() => handleDownload(fmt)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-blue-300/20 bg-white dark:bg-[#13224f] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-amber-500/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-blue-700 dark:text-amber-400" />
                <span>
                  {exporting === fmt
                    ? "Saving..."
                    : fmt === "jpeg"
                      ? "JPG"
                      : fmt.toUpperCase()}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Palette & Prompt */}
        {wallpaper.palette && wallpaper.palette.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-amber-100">
              <Palette className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
              <span>Palette</span>
            </span>
            {wallpaper.palette.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => handleCopyHex(hex)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-blue-300/18 bg-white dark:bg-[#111f48] px-2 py-1 text-[11px] font-mono-spec font-medium text-slate-800 dark:text-slate-100 hover:border-amber-500/60 transition-colors cursor-pointer"
              >
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: hex }}
                  className="h-3.5 w-3.5 rounded-sm ring-1 ring-black/15"
                />
                <span>{copiedHex === hex ? "Copied" : hex}</span>
              </button>
            ))}
          </div>
        )}

        <p className="text-xs leading-relaxed text-slate-600 dark:text-blue-200/75">
          {wallpaper.enhancedPrompt || wallpaper.prompt}
        </p>
      </div>
    </section>
  );
}
