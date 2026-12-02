import { useState } from "react";
import { Download, Heart, Layers, RefreshCw, Trash2 } from "lucide-react";
import {
  buildSafeFilename,
  exportWallpaperBlob,
  triggerBlobDownload,
} from "../services/imageProcessor";
import { DEFAULT_POST_PROCESS } from "../constants/presets";
import { WallpaperItem } from "../types/wallpaper";

interface GalleryViewProps {
  items: WallpaperItem[];
  activeId: string;
  onSelectInStudio: (item: WallpaperItem) => void;
  onToggleFavorite: (id: string) => void;
  onMakeVariation: (item: WallpaperItem) => void;
  onRegenerate: (item: WallpaperItem) => void;
  onDelete: (id: string) => void;
}

type GalleryFilter = "all" | "favorites" | "desktop" | "mobile";

export function GalleryView({
  items,
  activeId,
  onSelectInStudio,
  onToggleFavorite,
  onMakeVariation,
  onRegenerate,
  onDelete,
}: GalleryViewProps) {
  const [filter, setFilter] = useState<GalleryFilter>("all");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const filtered = items.filter((item) => {
    if (filter === "favorites") return item.favorite;
    if (filter === "desktop") return item.targetWidth >= item.targetHeight;
    if (filter === "mobile") return item.targetHeight > item.targetWidth;
    return true;
  });

  async function handleQuickDownload(item: WallpaperItem) {
    setDownloadingId(item.id);
    try {
      const blob = await exportWallpaperBlob(
        item.imageUrl,
        item.targetWidth,
        item.targetHeight,
        DEFAULT_POST_PROCESS,
        "png"
      );
      triggerBlobDownload(
        blob,
        buildSafeFilename(item.title, item.targetWidth, item.targetHeight, "png")
      );
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <section className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-blue-300/15 pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-amber-50">
            Atelier Gallery
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-blue-200/75">
            Your generated wallpapers and curated night-sky studies, cached locally for instant remixing.
          </p>
        </div>

        {/* Interactive filter tabs */}
        <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-blue-300/15 bg-slate-100 dark:bg-[#09122e] p-1">
          {(
            [
              { id: "all", label: `All (${items.length})` },
              {
                id: "favorites",
                label: `Favorites (${items.filter((i) => i.favorite).length})`,
              },
              { id: "desktop", label: "Desktop" },
              { id: "mobile", label: "Mobile" },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-white dark:bg-[#172a61] text-blue-950 dark:text-amber-300 shadow-sm"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-slate-200 dark:border-blue-300/15 bg-white/70 dark:bg-[#0c1738]/70 p-12 text-center">
          <p className="font-display text-lg font-semibold text-slate-800 dark:text-amber-100">
            No wallpapers in this view yet
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-blue-200/70">
            Star your favorite skies or paint a new scene in the Studio.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const isSelected = item.id === activeId;
            return (
              <article
                key={item.id}
                className={`group flex flex-col overflow-hidden rounded-2xl border transition-all duration-150 bg-white dark:bg-[#0c1738] ${
                  isSelected
                    ? "border-blue-800 dark:border-amber-400 shadow-md"
                    : "border-slate-200 dark:border-blue-300/15 hover:border-slate-300 dark:hover:border-blue-300/35"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectInStudio(item)}
                  className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-[#0e1f4d] to-[#060d24] text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </button>

                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div>
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-amber-50 truncate">
                      {item.title}
                    </h3>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-blue-200/70">
                      <span>{item.stylePreset}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-spec">
                        {item.targetWidth}×{item.targetHeight}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 dark:border-blue-300/10 pt-3">
                    <button
                      type="button"
                      onClick={() => onSelectInStudio(item)}
                      className="text-xs font-semibold text-blue-900 dark:text-amber-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Open in Studio
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(item.id)}
                        aria-label={item.favorite ? "Remove from favorites" : "Add to favorites"}
                        className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                          item.favorite
                            ? "text-amber-500 dark:text-amber-400"
                            : "text-slate-400 hover:text-slate-700 dark:hover:text-white"
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${item.favorite ? "fill-current" : ""}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => onMakeVariation(item)}
                        aria-label="Create variation"
                        title="Create variation"
                        className="rounded-lg p-1.5 text-slate-500 dark:text-blue-200/75 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        <Layers className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onRegenerate(item)}
                        aria-label="Regenerate from prompt"
                        title="Regenerate"
                        className="rounded-lg p-1.5 text-slate-500 dark:text-blue-200/75 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        <RefreshCw className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleQuickDownload(item)}
                        disabled={downloadingId === item.id}
                        aria-label="Download PNG"
                        title="Download PNG"
                        className="rounded-lg p-1.5 text-slate-500 dark:text-blue-200/75 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        <Download className="h-4 w-4" />
                      </button>

                      {!item.isCurated && (
                        <button
                          type="button"
                          onClick={() => onDelete(item.id)}
                          aria-label="Delete wallpaper"
                          title="Delete"
                          className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
