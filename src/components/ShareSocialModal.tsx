import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  MessageSquare,
  Send,
  Share2,
  Sparkles,
  X,
} from "lucide-react";
import {
  postWallpaperToDiscordWebhook,
  requestSocialCaption,
  stagePinterestPinMedia,
} from "../services/api";
import {
  buildSafeFilename,
  exportWallpaperBlob,
  getArtisticCssFilter,
  triggerBlobDownload,
} from "../services/imageProcessor";
import {
  loadDiscordWebhookUrl,
  saveDiscordWebhookUrl,
} from "../services/storage";
import { PostProcessSettings, WallpaperItem } from "../types/wallpaper";
import {
  buildDefaultSocialCaption,
  buildDiscordMarkdownTemplate,
  buildPinterestPinDescription,
  buildPinterestPinUrl,
  canUseNativeImageShare,
  isValidDiscordWebhookUrl,
  shareWallpaperViaWebShare,
} from "../utils/wallpaperHelpers";

interface ShareSocialModalProps {
  wallpaper: WallpaperItem | null;
  targetWidth: number;
  targetHeight: number;
  postProcess: PostProcessSettings;
  onClose: () => void;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not encode preview image."));
    reader.readAsDataURL(blob);
  });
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

  // Discord Webhook & Template state
  const [discordPanelOpen, setDiscordPanelOpen] = useState(false);
  const [discordWebhookUrl, setDiscordWebhookUrl] = useState<string>(() =>
    loadDiscordWebhookUrl()
  );
  const [rememberWebhook, setRememberWebhook] = useState<boolean>(() =>
    Boolean(loadDiscordWebhookUrl())
  );
  const [isPostingDiscord, setIsPostingDiscord] = useState(false);
  const [copiedDiscordTemplate, setCopiedDiscordTemplate] = useState(false);

  // Pinterest dynamic URL & staged HTTPS image state
  const [stagedPinMediaUrl, setStagedPinMediaUrl] = useState<string | null>(null);
  const [isPreparingPinMedia, setIsPreparingPinMedia] = useState(false);
  const [copiedPinUrl, setCopiedPinUrl] = useState(false);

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
    setCopiedDiscordTemplate(false);
    setCopiedPinUrl(false);
    setDiscordPanelOpen(false);
  }, [wallpaper, targetWidth, targetHeight]);

  useEffect(() => {
    if (!wallpaper) {
      setStagedPinMediaUrl(null);
      setIsPreparingPinMedia(false);
      return;
    }

    let cancelled = false;
    setStagedPinMediaUrl(null);
    setIsPreparingPinMedia(true);

    async function preparePinMedia() {
      if (!wallpaper) return;
      try {
        const maxEdge = 1600;
        const scale = Math.min(1, maxEdge / Math.max(targetWidth, targetHeight));
        const pinW = Math.max(256, Math.round(targetWidth * scale));
        const pinH = Math.max(256, Math.round(targetHeight * scale));
        const blob = await exportWallpaperBlob(
          wallpaper.imageUrl,
          pinW,
          pinH,
          postProcess,
          "jpeg",
          0.9
        );
        if (cancelled) return;
        const dataUrl = await blobToDataUrl(blob);
        if (cancelled) return;
        const staged = await stagePinterestPinMedia(dataUrl);
        if (cancelled) return;
        setStagedPinMediaUrl(`${window.location.origin}${staged.mediaPath}`);
      } catch {
        // Fallback smoothly to static asset URL if staging fails
      } finally {
        if (!cancelled) {
          setIsPreparingPinMedia(false);
        }
      }
    }

    void preparePinMedia();
    return () => {
      cancelled = true;
    };
  }, [wallpaper, targetWidth, targetHeight, postProcess]);

  const discordTemplate = useMemo(() => {
    if (!wallpaper) return "";
    return buildDiscordMarkdownTemplate({
      title: wallpaper.title,
      stylePreset: wallpaper.stylePreset,
      width: targetWidth,
      height: targetHeight,
      prompt: wallpaper.prompt,
      caption,
      palette: wallpaper.palette,
      cloudUrl: wallpaper.cloudUrl,
    });
  }, [wallpaper, targetWidth, targetHeight, caption]);

  const fallbackPinMediaUrl = useMemo(() => {
    if (!wallpaper) return undefined;
    if (
      wallpaper.imageUrl.startsWith("https://") ||
      wallpaper.imageUrl.startsWith("http://")
    ) {
      return wallpaper.imageUrl;
    }
    if (wallpaper.imageUrl.startsWith("/")) {
      return `${window.location.origin}${wallpaper.imageUrl}`;
    }
    return undefined;
  }, [wallpaper]);

  const pinterestPinUrl = useMemo(() => {
    if (!wallpaper) return "https://www.pinterest.com/pin/create/button/";
    const pageUrl = wallpaper.cloudUrl || window.location.origin;
    const mediaUrl = stagedPinMediaUrl ?? fallbackPinMediaUrl;
    const description = buildPinterestPinDescription({
      title: wallpaper.title,
      stylePreset: wallpaper.stylePreset,
      width: targetWidth,
      height: targetHeight,
      caption,
      tags: wallpaper.tags,
      palette: wallpaper.palette,
    });
    return buildPinterestPinUrl({ pageUrl, mediaUrl, description });
  }, [
    wallpaper,
    stagedPinMediaUrl,
    fallbackPinMediaUrl,
    targetWidth,
    targetHeight,
    caption,
  ]);

  if (!wallpaper) return null;

  const activeFilterCss = getArtisticCssFilter(postProcess.artisticFilter);
  const webShareAvailable = canUseNativeImageShare();
  const webhookValid = isValidDiscordWebhookUrl(discordWebhookUrl);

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

  async function handleNativeShare(overrideText?: string) {
    if (!wallpaper) return;
    setIsSharing(true);
    setStatusMessage(null);
    const shareText = overrideText ?? caption;
    try {
      const blob = await exportWallpaperBlob(
        wallpaper.imageUrl,
        targetWidth,
        targetHeight,
        postProcess,
        "png"
      );
      const filename = buildSafeFilename(wallpaper.title, targetWidth, targetHeight, "png");
      const result = await shareWallpaperViaWebShare(blob, filename, wallpaper.title, shareText);
      if (result.shared) {
        setStatusMessage(
          result.mode === "files"
            ? "Shared artwork and formatted caption to your chosen app."
            : "Shared formatted text via your browser share sheet."
        );
      } else {
        await navigator.clipboard.writeText(shareText);
        triggerBlobDownload(blob, filename);
        setStatusMessage(
          "Web Share is unavailable in this browser — downloaded the PNG and copied your message."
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

  async function handlePostToDiscordWebhook() {
    if (!wallpaper) return;
    if (!webhookValid) {
      setDiscordPanelOpen(true);
      setStatusMessage(
        "Paste a valid https://discord.com/api/webhooks/... URL or copy the formatted template below."
      );
      return;
    }

    setIsPostingDiscord(true);
    setStatusMessage(null);
    try {
      if (rememberWebhook) {
        saveDiscordWebhookUrl(discordWebhookUrl);
      } else {
        saveDiscordWebhookUrl("");
      }

      // Fit attachment preview cleanly under Discord's 8MB webhook limit
      const maxEdge = 1600;
      const scale = Math.min(1, maxEdge / Math.max(targetWidth, targetHeight));
      const shareW = Math.max(256, Math.round(targetWidth * scale));
      const shareH = Math.max(256, Math.round(targetHeight * scale));

      let imageDataUrl: string | undefined;
      try {
        const blob = await exportWallpaperBlob(
          wallpaper.imageUrl,
          shareW,
          shareH,
          postProcess,
          "webp",
          0.9
        );
        if (blob.size <= 6_500_000) {
          imageDataUrl = await blobToDataUrl(blob);
        }
      } catch {
        // Fallback to metadata-only Discord embed if image export fails
        imageDataUrl = undefined;
      }

      const result = await postWallpaperToDiscordWebhook({
        webhookUrl: discordWebhookUrl.trim(),
        title: wallpaper.title,
        prompt: wallpaper.prompt,
        stylePreset: wallpaper.stylePreset,
        targetWidth,
        targetHeight,
        caption,
        palette: wallpaper.palette,
        cloudUrl: wallpaper.cloudUrl,
        imageDataUrl,
      });

      setStatusMessage(
        result.attachedImage
          ? `Posted "${wallpaper.title}" embed + artwork preview directly to your Discord channel.`
          : `Posted "${wallpaper.title}" metadata embed to your Discord channel.`
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error
          ? err.message
          : "Could not post to Discord webhook right now."
      );
    } finally {
      setIsPostingDiscord(false);
    }
  }

  async function handleShareToDiscordClick() {
    if (webhookValid) {
      await handlePostToDiscordWebhook();
    } else {
      setDiscordPanelOpen((prev) => !prev);
    }
  }

  async function handleCopyDiscordTemplate() {
    await navigator.clipboard.writeText(discordTemplate);
    setCopiedDiscordTemplate(true);
    setStatusMessage("Copied formatted Discord template (title, style, palette, and prompt).");
    setTimeout(() => setCopiedDiscordTemplate(false), 1800);
  }

  async function handleCopyPinterestUrl() {
    await navigator.clipboard.writeText(pinterestPinUrl);
    setCopiedPinUrl(true);
    setStatusMessage("Copied dynamic Pinterest Pin URL with image and wallpaper metadata.");
    setTimeout(() => setCopiedPinUrl(false), 1800);
  }

  function handleShareToPinterestClick() {
    setStatusMessage(
      `Opened Pinterest Pin composer for "${wallpaper?.title ?? "wallpaper"}" with image and metadata.`
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-social-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="my-auto w-full max-w-lg rounded-2xl border border-slate-200 dark:border-blue-300/20 bg-white dark:bg-[#0c1738] p-6 shadow-2xl"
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
              Post to Twitter/X, Pinterest, Instagram, or instantly to Discord via webhook or formatted template.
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
          <div className="min-w-0 flex-1">
            <p className="font-display text-base font-bold text-slate-900 dark:text-amber-50 truncate">
              {wallpaper.title}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-blue-200/70">
              {wallpaper.stylePreset} ·{" "}
              <span className="font-mono-spec">
                {targetWidth} × {targetHeight} px
              </span>
            </p>
            {wallpaper.cloudUrl && (
              <p className="mt-0.5 text-[11px] font-medium text-blue-800 dark:text-amber-300 truncate">
                Public link included in shares
              </p>
            )}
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
            rows={3}
            maxLength={500}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            className="w-full resize-none rounded-xl border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#081028] px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 dark:text-slate-100 focus:border-blue-700 dark:focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 dark:focus:ring-amber-400/25"
          />

          <div className="flex justify-between text-[11px] text-slate-500 dark:text-blue-200/65">
            <span>Ready for Twitter/X, Pinterest, Instagram &amp; Discord</span>
            <span className="font-mono-spec">{caption.length} / 280 chars</span>
          </div>
        </div>

        {/* Pinterest Pin URL Status Strip */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/90 dark:border-blue-300/15 bg-slate-50/70 dark:bg-[#081028] px-3.5 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="h-4 w-4 text-[#E60023] shrink-0"
            >
              <path d="M12 2C6.477 2 2 6.477 2 12c0 4.237 2.636 7.855 6.356 9.312-.088-.791-.167-2.005.035-2.868.181-.78 1.172-4.97 1.172-4.97s-.299-.6-.299-1.486c0-1.39.806-2.428 1.81-2.428.852 0 1.264.64 1.264 1.408 0 .858-.546 2.14-.828 3.33-.236.995.5 1.807 1.48 1.807 1.778 0 3.144-1.874 3.144-4.58 0-2.393-1.72-4.068-4.176-4.068-2.845 0-4.516 2.135-4.516 4.34 0 .859.331 1.781.745 2.281a.3.3 0 0 1 .069.288l-.278 1.133c-.044.183-.145.223-.335.134-1.249-.581-2.03-2.407-2.03-3.874 0-3.154 2.292-6.052 6.608-6.052 3.469 0 6.165 2.473 6.165 5.776 0 3.447-2.173 6.22-5.19 6.22-1.013 0-1.965-.525-2.291-1.148l-.623 2.378c-.226.869-.835 1.958-1.244 2.621.937.29 1.931.446 2.962.446 5.523 0 10-4.477 10-10S17.523 2 12 2z" />
            </svg>
            <span className="text-xs font-semibold text-slate-900 dark:text-amber-100">
              Pinterest Pin Scheme
            </span>
            <span className="text-[11px] text-slate-500 dark:text-blue-200/70 truncate">
              {isPreparingPinMedia
                ? "· Staging Pin image..."
                : stagedPinMediaUrl || fallbackPinMediaUrl
                  ? "· Image & metadata ready"
                  : "· Metadata ready"}
            </span>
          </div>
          <button
            type="button"
            onClick={handleCopyPinterestUrl}
            className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedPinUrl ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            <span>{copiedPinUrl ? "Copied Pin URL" : "Copy Pin URL"}</span>
          </button>
        </div>

        {/* Discord Webhook & Formatted Template Section */}
        <div className="mt-4 rounded-xl border border-slate-200/90 dark:border-blue-300/15 bg-slate-50/70 dark:bg-[#081028] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <MessageSquare className="h-4 w-4 text-indigo-600 dark:text-indigo-300 shrink-0" />
              <span className="text-xs font-semibold text-slate-900 dark:text-amber-100 truncate">
                Discord Channel Post
              </span>
              {webhookValid && (
                <span className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300 truncate">
                  · Webhook ready
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setDiscordPanelOpen((prev) => !prev)}
              aria-expanded={discordPanelOpen}
              className="text-xs font-semibold text-blue-800 dark:text-amber-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {discordPanelOpen ? "Hide options" : "Configure / Template"}
            </button>
          </div>

          {discordPanelOpen && (
            <div className="mt-3 flex flex-col gap-3 border-t border-slate-200/70 dark:border-blue-300/12 pt-3">
              <div>
                <label
                  htmlFor="discord-webhook-input"
                  className="block text-[11px] font-medium text-slate-700 dark:text-blue-200/80 mb-1"
                >
                  Discord Webhook URL
                </label>
                <input
                  id="discord-webhook-input"
                  type="url"
                  value={discordWebhookUrl}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setDiscordWebhookUrl(nextVal);
                    if (rememberWebhook) {
                      saveDiscordWebhookUrl(nextVal);
                    }
                  }}
                  placeholder="https://discord.com/api/webhooks/..."
                  className="w-full rounded-lg border border-slate-200 dark:border-blue-300/20 bg-white dark:bg-[#0c1738] px-3 py-2 font-mono-spec text-[11px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-blue-200/40 focus:border-indigo-500 dark:focus:border-amber-400 focus:outline-none"
                />
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-blue-200/75 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rememberWebhook}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setRememberWebhook(checked);
                        saveDiscordWebhookUrl(checked ? discordWebhookUrl : "");
                      }}
                      className="h-3.5 w-3.5 rounded border-slate-300 accent-indigo-600 dark:accent-amber-400 cursor-pointer"
                    />
                    <span>Remember webhook on this device</span>
                  </label>
                  <button
                    type="button"
                    disabled={!webhookValid || isPostingDiscord}
                    onClick={handlePostToDiscordWebhook}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="h-3 w-3" />
                    <span>{isPostingDiscord ? "Posting..." : "Post to Webhook"}</span>
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-200/70 dark:border-blue-300/12 pt-2.5">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11px] font-medium text-slate-700 dark:text-blue-200/80">
                    Formatted Discord Template
                  </span>
                  <div className="flex items-center gap-3">
                    {webShareAvailable && (
                      <button
                        type="button"
                        disabled={isSharing}
                        onClick={() => void handleNativeShare(discordTemplate)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-800 dark:text-amber-300 hover:underline cursor-pointer"
                      >
                        <Share2 className="h-3 w-3" />
                        <span>Web Share</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCopyDiscordTemplate}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                    >
                      {copiedDiscordTemplate ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedDiscordTemplate ? "Copied" : "Copy Template"}</span>
                    </button>
                  </div>
                </div>
                <pre className="max-h-24 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200/80 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] p-2.5 font-mono-spec text-[10px] leading-relaxed text-slate-700 dark:text-blue-100/85">
                  {discordTemplate}
                </pre>
              </div>
            </div>
          )}
        </div>

        {statusMessage && (
          <div
            role="status"
            className="mt-3 rounded-xl border border-blue-700/25 dark:border-amber-400/35 bg-blue-50 dark:bg-amber-400/10 px-3.5 py-2.5 text-xs font-medium text-blue-950 dark:text-amber-100"
          >
            {statusMessage}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200/70 dark:border-blue-300/10 pt-4">
          <button
            type="button"
            disabled={isSharing || isPostingDiscord}
            onClick={handleDownloadAndCopy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-blue-300/20 bg-slate-50 dark:bg-[#13224f] px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-amber-500/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download PNG + Copy</span>
          </button>

          <a
            href={pinterestPinUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleShareToPinterestClick}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#E60023] hover:bg-[#ad081b] px-4 py-2.5 text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="h-3.5 w-3.5 shrink-0"
            >
              <path d="M12 2C6.477 2 2 6.477 2 12c0 4.237 2.636 7.855 6.356 9.312-.088-.791-.167-2.005.035-2.868.181-.78 1.172-4.97 1.172-4.97s-.299-.6-.299-1.486c0-1.39.806-2.428 1.81-2.428.852 0 1.264.64 1.264 1.408 0 .858-.546 2.14-.828 3.33-.236.995.5 1.807 1.48 1.807 1.778 0 3.144-1.874 3.144-4.58 0-2.393-1.72-4.068-4.176-4.068-2.845 0-4.516 2.135-4.516 4.34 0 .859.331 1.781.745 2.281a.3.3 0 0 1 .069.288l-.278 1.133c-.044.183-.145.223-.335.134-1.249-.581-2.03-2.407-2.03-3.874 0-3.154 2.292-6.052 6.608-6.052 3.469 0 6.165 2.473 6.165 5.776 0 3.447-2.173 6.22-5.19 6.22-1.013 0-1.965-.525-2.291-1.148l-.623 2.378c-.226.869-.835 1.958-1.244 2.621.937.29 1.931.446 2.962.446 5.523 0 10-4.477 10-10S17.523 2 12 2z" />
            </svg>
            <span>
              {isPreparingPinMedia ? "Preparing Pin..." : "Share to Pinterest"}
            </span>
          </a>

          <button
            type="button"
            disabled={isPostingDiscord || isSharing}
            onClick={() => void handleShareToDiscordClick()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 px-4 py-2.5 text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>
              {isPostingDiscord
                ? "Posting to Discord..."
                : "Share to Discord"}
            </span>
          </button>

          {webShareAvailable && (
            <button
              type="button"
              disabled={isSharing || isPostingDiscord}
              onClick={() => void handleNativeShare()}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-900 dark:bg-amber-400 px-4 py-2.5 text-xs font-bold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{isSharing ? "Preparing..." : "Web Share"}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
