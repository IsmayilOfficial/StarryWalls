import { useState } from "react";
import { Check, Copy, Download, Monitor, Share2, Smartphone, Terminal } from "lucide-react";
import {
  buildSafeFilename,
  exportWallpaperBlob,
  triggerBlobDownload,
} from "../services/imageProcessor";
import { PostProcessSettings, WallpaperItem } from "../types/wallpaper";
import {
  buildWindowsWallpaperScript,
  canUseNativeImageShare,
  downloadTextFile,
  shareImageBlobToAndroid,
} from "../utils/wallpaperHelpers";

interface SetWallpaperViewProps {
  wallpaper: WallpaperItem;
  targetWidth: number;
  targetHeight: number;
  postProcess: PostProcessSettings;
}

export function SetWallpaperView({
  wallpaper,
  targetWidth,
  targetHeight,
  postProcess,
}: SetWallpaperViewProps) {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);

  const filename = buildSafeFilename(wallpaper.title, targetWidth, targetHeight, "png");
  const psScript = buildWindowsWallpaperScript(filename);
  const shareSupported = canUseNativeImageShare();

  async function handleDownloadImage() {
    setBusyAction("download");
    setStatusMessage(null);
    try {
      const blob = await exportWallpaperBlob(
        wallpaper.imageUrl,
        targetWidth,
        targetHeight,
        postProcess,
        "png"
      );
      triggerBlobDownload(blob, filename);
      setStatusMessage(`Saved ${filename} (${targetWidth} × ${targetHeight} px).`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Could not export image.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDownloadWindowsBundle() {
    setBusyAction("windows");
    setStatusMessage(null);
    try {
      const blob = await exportWallpaperBlob(
        wallpaper.imageUrl,
        targetWidth,
        targetHeight,
        postProcess,
        "png"
      );
      triggerBlobDownload(blob, filename);
      downloadTextFile(psScript, "StarryWalls-SetWallpaper.ps1");
      setStatusMessage(
        "Downloaded both your PNG wallpaper and StarryWalls-SetWallpaper.ps1 into the same folder."
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Could not prepare Windows bundle.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAndroidShare() {
    setBusyAction("android");
    setStatusMessage(null);
    try {
      const blob = await exportWallpaperBlob(
        wallpaper.imageUrl,
        targetWidth,
        targetHeight,
        postProcess,
        "png"
      );
      const shared = await shareImageBlobToAndroid(blob, filename, wallpaper.title);
      if (!shared) {
        triggerBlobDownload(blob, filename);
        setStatusMessage(
          "Your browser does not support direct file sharing. We downloaded the image instead — open it in Google Photos or Files and tap 'Use as wallpaper'."
        );
      } else {
        setStatusMessage("Opened Android share sheet. Choose 'Wallpaper' or 'Photos'.");
      }
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        setStatusMessage(
          "Share sheet was unavailable; try downloading the PNG directly and setting it from your Gallery app."
        );
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCopyScript() {
    await navigator.clipboard.writeText(psScript);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 1800);
  }

  return (
    <section className="mx-auto max-w-[1160px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="border-b border-slate-200 dark:border-blue-300/15 pb-5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-amber-50">
          Set as Wallpaper
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-blue-200/75">
          Apply <span className="font-semibold text-slate-900 dark:text-amber-200">{wallpaper.title}</span>{" "}
          (<span className="font-mono-spec">{targetWidth} × {targetHeight} px</span>) cleanly on Windows PCs or Android phones.
        </p>
      </div>

      {statusMessage && (
        <div className="mt-5 rounded-xl border border-blue-700/25 dark:border-amber-400/35 bg-blue-50 dark:bg-amber-400/10 px-4 py-3 text-xs font-medium text-blue-950 dark:text-amber-100">
          {statusMessage}
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Windows Card */}
        <div className="flex flex-col justify-between gap-5 rounded-2xl border border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] p-6">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-900/10 dark:bg-amber-400/15 text-blue-900 dark:text-amber-300">
                <Monitor className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-amber-50">
                  Windows 11 / 10 Desktop
                </h2>
                <p className="text-xs text-slate-500 dark:text-blue-200/70">
                  Instant PowerShell setter or Windows Settings steps
                </p>
              </div>
            </div>

            <ol className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200 list-decimal list-inside">
              <li>
                Download both the PNG artwork and the helper script into your{" "}
                <span className="font-mono-spec text-xs">Downloads</span> folder.
              </li>
              <li>
                Right-click <span className="font-mono-spec text-xs">StarryWalls-SetWallpaper.ps1</span>{" "}
                and choose <span className="font-semibold">Run with PowerShell</span>.
              </li>
              <li>
                Or open <span className="font-semibold">Settings → Personalization → Background</span>{" "}
                and browse to the downloaded PNG.
              </li>
            </ol>

            <div className="rounded-xl border border-slate-200 dark:border-blue-300/15 bg-slate-50 dark:bg-[#070f26] p-3.5">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-blue-200">
                  <Terminal className="h-3.5 w-3.5" />
                  <span>PowerShell Script Preview</span>
                </span>
                <button
                  type="button"
                  onClick={handleCopyScript}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-800 dark:text-amber-300 hover:underline cursor-pointer"
                >
                  {copiedScript ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedScript ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <pre className="font-mono-spec max-h-40 overflow-auto text-[11px] leading-relaxed text-slate-600 dark:text-blue-200/75">
                {psScript}
              </pre>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleDownloadWindowsBundle}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-900 dark:bg-amber-400 px-4 py-2.5 text-xs font-bold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>
                {busyAction === "windows" ? "Preparing..." : "Download PNG + PowerShell Script"}
              </span>
            </button>
          </div>
        </div>

        {/* Android Card */}
        <div className="flex flex-col justify-between gap-5 rounded-2xl border border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] p-6">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-900/10 dark:bg-amber-400/15 text-blue-900 dark:text-amber-300">
                <Smartphone className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-amber-50">
                  Android Lock &amp; Home Screen
                </h2>
                <p className="text-xs text-slate-500 dark:text-blue-200/70">
                  Share directly to your system Wallpaper picker or download full resolution
                </p>
              </div>
            </div>

            <ol className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200 list-decimal list-inside">
              <li>
                Tap <span className="font-semibold">Share to Wallpaper Picker</span> on Android Chrome,
                or download the full-resolution portrait PNG.
              </li>
              <li>
                Select <span className="font-semibold">Photos</span> or{" "}
                <span className="font-semibold">Wallpaper &amp; style</span> from the Android share menu.
              </li>
              <li>
                In the Studio preview, use <span className="font-semibold">Safe-zone guide</span> and{" "}
                <span className="font-semibold">Icon Readability Blur</span> so your clock and app icons
                stay effortlessly readable.
              </li>
            </ol>

            <div className="rounded-xl border border-slate-200 dark:border-blue-300/15 bg-slate-50 dark:bg-[#070f26] p-4 flex items-center gap-4">
              <img
                src={wallpaper.imageUrl}
                alt={wallpaper.title}
                referrerPolicy="no-referrer"
                className="h-24 w-14 rounded-lg object-cover ring-1 ring-slate-300 dark:ring-blue-300/20 shrink-0"
              />
              <div className="min-w-0 text-xs text-slate-600 dark:text-blue-200/80 space-y-1">
                <p className="font-semibold text-slate-900 dark:text-amber-100 truncate">
                  {wallpaper.title}
                </p>
                <p className="font-mono-spec">
                  Target: {targetWidth} × {targetHeight} px
                </p>
                <p>
                  {targetHeight > targetWidth
                    ? "Portrait ratio ready for Android lockscreens."
                    : "Tip: Switch Device Target to Android in Studio for tall 20:9 portrait framing."}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {shareSupported && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleAndroidShare}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-900 dark:bg-amber-400 px-4 py-2.5 text-xs font-bold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 transition-colors cursor-pointer"
              >
                <Share2 className="h-4 w-4" />
                <span>
                  {busyAction === "android" ? "Opening Share..." : "Share to Wallpaper Picker"}
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleDownloadImage}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-blue-300/20 bg-slate-50 dark:bg-[#13224f] px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-amber-500/50 transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{busyAction === "download" ? "Saving..." : "Download PNG"}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
