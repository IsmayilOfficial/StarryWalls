import { useEffect } from "react";
import { X } from "lucide-react";
import { getArtisticCssFilter } from "../services/imageProcessor";
import { ArtisticFilterId, WallpaperItem } from "../types/wallpaper";

interface LightboxModalProps {
  wallpaper: WallpaperItem | null;
  artisticFilter?: ArtisticFilterId;
  onClose: () => void;
}

export function LightboxModal({
  wallpaper,
  artisticFilter = "none",
  onClose,
}: LightboxModalProps) {
  useEffect(() => {
    if (!wallpaper) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [wallpaper, onClose]);

  if (!wallpaper) return null;

  const cssFilter = getArtisticCssFilter(artisticFilter);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={wallpaper.title}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 p-4 sm:p-8 backdrop-blur-md"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close fullscreen preview"
        className="fixed top-5 right-5 rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      >
        <X className="h-5 w-5" />
      </button>

      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] max-w-[92vw] flex-col items-center gap-3"
      >
        <img
          src={wallpaper.imageUrl}
          alt={wallpaper.title}
          referrerPolicy="no-referrer"
          style={{ filter: cssFilter === "none" ? undefined : cssFilter }}
          className="max-h-[80vh] max-w-full rounded-xl object-contain shadow-2xl ring-1 ring-white/15"
        />
        <div className="text-center text-white">
          <p className="font-display text-lg font-semibold text-amber-100">{wallpaper.title}</p>
          <p className="mt-0.5 text-xs text-blue-200/80">
            {wallpaper.stylePreset} ·{" "}
            <span className="font-mono-spec">
              {wallpaper.targetWidth} × {wallpaper.targetHeight} px
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
