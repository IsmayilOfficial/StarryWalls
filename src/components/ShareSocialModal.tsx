import { useEffect, useState } from "react";
import { Check, Copy, Download, Share2, Sparkles, X } from "lucide-react";
import { requestSocialCaption } from "../services/api";
import {
  buildSafeFilename,
  exportWallpaperBlob,
  getArtisticCssFilter,
  triggerBlobDownload,
} from "../services/imageProcessor";
import { PostProcessSettings, WallpaperItem } from "../types/wallpaper";
import {
  buildDefaultSocialCaption,
  canUseNativeImageShare,
  shareWallpaperViaWebShare,
} from "../utils/wallpaperHelpers";

interface ShareSocialModalProps {
  wallpaper: WallpaperItem | null;
  targetWidth: number;
  targetHeight: number;
  postProcess: PostProcessSettings;
  onClose: () => void;
}

export function ShareSocialModal({
  wallpaper,
  targetWidth,
  targetHeight,
  postProcess,
  onClose,
}: ShareSocialModalProps) {
  const [caption, setCaption] = useState("");
  const [isRewriting, setIsRewriting] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!wallpaper) return;
    setCaption(
      buildDefaultSocialCaption(
        wallpaper.title,
        wallpaper.stylePreset,
        targetWidth,
        targetHeight
      )
    );
    setStatusMessage(null);
    setCopied(false);
  }, [wallpaper, targetWidth, targetHeight]);

  if (!wallpaper) return null;

  const activeFilterCss = getArtisticCssFilter(postProcess.artisticFilter);
  const webShareAvailable = canUseNativeImageShare();

  async function handleRewriteCaption() {
    if (!wallpaper) return;
    setIsRewriting(true);
    setStatusMessage(null);
    try {
      const res = await requestSocialCaption({
        title: wallpaper.title,
        prompt: wallpaper.prompt,
        stylePreset: wallpaper.stylePreset,
        targetWidth,
        targetHeight,
      });
      setCaption(res.caption);
    } catch {
      setStatusMessage("Using local caption template — AI rewrite is currently unavailable.");
    } finally {
      setIsRewriting(false);
    }
  }

  async function handleCopyCaption() {
    await navigator.clipboard.writeText(caption);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleNativeShare() {
    if (!wallpaper) return;
    setIsSharing(true);
    setStatusMessage(null);
    try {
      const blob = await exportWallpaperBlob(
        wallpaper.imageUrl,
        targetWidth,
        targetHeight,
        postProcess,
        "png"
      );
      const filename = buildSafeFilename(wallpaper.title, targetWidth, targetHeight, "png");
      const result = await shareWallpaperViaWebShare(blob, filename, wallpaper.title, caption);
      if (result.shared) {
        setStatusMessage(
          result.mode === "files"
            ? "Shared artwork and caption to your chosen social app."
            : "Shared caption via your browser share sheet."
        );
      } else {
        await navigator.clipboard.writeText(caption);
        triggerBlobDownload(blob, filename);
        setStatusMessage(
          "Web Share is unavailable in this browser — downloaded the PNG and copied your caption."
        );
      }
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        setStatusMessage(
          "Could not open the system share sheet. Use Download PNG + Copy Caption below."
        );
      }
    } finally {
      setIsSharing(false);
    }
  }

  async function handleDownloadAndCopy() {
    if (!wallpaper) return;
    setIsSharing(true);
    setStatusMessage(null);
    try {
      const blob = await exportWallpaperBlob(
        wallpaper.imageUrl,
        targetWidth,
        targetHeight,
        postProcess,
        "png"
      );
      const filename = buildSafeFilename(wallpaper.title, targetWidth, targetHeight, "png");
      triggerBlobDownload(blob, filename);
      await navigator.clipboard.writeText(caption);
      setStatusMessage(`Downloaded ${filename} and copied caption to clipboard.`);
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : "Could not prepare wallpaper for sharing."
      );
    } finally {
      setIsSharing(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-social-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-blue-300/20 bg-white dark:bg-[#0c1738] p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 dark:border-blue-300/12 pb-4">
          <div>
            <h2
              id="share-social-title"
              className="font-display text-xl font-bold text-slate-900 dark:text-amber-50"
            >
              Share to Social
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-blue-200/75">
              Post directly to Twitter/X, Instagram, or mobile apps with an auto-generated caption.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="rounded-lg p-1.5 text-slate-500 dark:text-blue-200/70 hover:bg-slate-100 dark:hover:bg-[#162758] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Artwork summary */}
        <div className="mt-4 flex items-center gap-3.5 rounded-xl border border-slate-200/80 dark:border-blue-300/12 bg-slate-50 dark:bg-[#081028] p-3">
          <img
            src={wallpaper.imageUrl}
            alt={wallpaper.title}
            referrerPolicy="no-referrer"
            style={{ filter: activeFilterCss === "none" ? undefined : activeFilterCss }}
            className="h-16 w-24 rounded-lg object-cover ring-1 ring-slate-300 dark:ring-blue-300/20 shrink-0"
          />
          <div className="min-w-0">
            <p className="font-display text-base font-bold text-slate-900 dark:text-amber-50 truncate">
              {wallpaper.title}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-blue-200/70">
              {wallpaper.stylePreset} ·{" "}
              <span className="font-mono-spec">
                {targetWidth} × {targetHeight} px
              </span>
            </p>
          </div>
        </div>

        {/* Editable Auto-Generated Caption */}
        <div className="mt-4 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="social-caption-input"
              className="text-xs font-semibold text-slate-800 dark:text-amber-100"
            >
              Auto-Generated Caption
            </label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleRewriteCaption}
                disabled={isRewriting}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-800 dark:text-amber-300 hover:underline disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{isRewriting ? "Writing..." : "Rewrite with AI"}</span>
              </button>
              <button
                type="button"
                onClick={handleCopyCaption}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-blue-200 hover:underline cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            </div>
          </div>

          <textarea
            id="social-caption-input"
            rows={4}
            maxLength={500}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            className="w-full resize-none rounded-xl border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#081028] px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 dark:text-slate-100 focus:border-blue-700 dark:focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 dark:focus:ring-amber-400/25"
          />

          <div className="flex justify-between text-[11px] text-slate-500 dark:text-blue-200/65">
            <span>Ready for Twitter/X &amp; Instagram</span>
            <span className="font-mono-spec">{caption.length} / 280 chars</span>
          </div>
        </div>

        {statusMessage && (
          <div className="mt-3 rounded-xl border border-blue-700/25 dark:border-amber-400/35 bg-blue-50 dark:bg-amber-400/10 px-3.5 py-2.5 text-xs font-medium text-blue-950 dark:text-amber-100">
            {statusMessage}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200/70 dark:border-blue-300/10 pt-4">
          <button
            type="button"
            disabled={isSharing}
            onClick={handleDownloadAndCopy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-blue-300/20 bg-slate-50 dark:bg-[#13224f] px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-amber-500/50 transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download PNG + Copy Caption</span>
          </button>

          {webShareAvailable && (
            <button
              type="button"
              disabled={isSharing}
              onClick={handleNativeShare}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-900 dark:bg-amber-400 px-4 py-2.5 text-xs font-bold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 transition-colors cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{isSharing ? "Preparing..." : "Share via Device Sheet"}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
