import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  ArrowUpDown,
  Check,
  CheckSquare,
  ChevronDown,
  Clock,
  Cloud,
  CloudOff,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  Heart,
  ImagePlus,
  Layers,
  LayoutGrid,
  LayoutPanelLeft,
  Link2,
  LogOut,
  Monitor,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Smartphone,
  Square,
  Tag,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { DropdownMenu } from "./DropdownMenu";
import { DEFAULT_POST_PROCESS } from "../constants/presets";
import { requestAutoTagWallpaper } from "../services/api";
import {
  importLocalImageFile,
  isSupportedImageFile,
} from "../services/bulkImport";
import {
  buildSafeFilename,
  encodeImageThumbnailDataUrl,
  exportWallpaperBlob,
  triggerBlobDownload,
} from "../services/imageProcessor";
import {
  DEFAULT_EXPORT_PRESETS,
  GalleryLayoutMode,
  TRASH_RETENTION_DAYS,
  getRemainingTrashDays,
  loadExportPresets,
  loadGalleryLayoutPreference,
  saveExportPresets,
  saveGalleryLayoutPreference,
  subscribePreferencesSync,
} from "../services/storage";
import {
  DeviceCategory,
  ExportFormat,
  ExportPreset,
  WallpaperItem,
} from "../types/wallpaper";

export interface CloudSyncUserSummary {
  uid: string;
  displayName: string | null;
  email: string | null;
}

interface GalleryViewProps {
  items: WallpaperItem[];
  activeId: string;
  cloudUser: CloudSyncUserSummary | null;
  syncingIds: string[];
  isLiveSyncConnected: boolean;
  lastSyncAt: string | null;
  isManualSyncing: boolean;
  onManualSyncRefresh: () => Promise<void>;
  onCloudSignIn: () => Promise<void>;
  onCloudSignOut: () => Promise<void>;
  onCloudSync: (item: WallpaperItem) => Promise<string | null>;
  onUnsyncCloud: (item: WallpaperItem) => Promise<void>;
  onOpenPublicLink: (item: WallpaperItem) => void;
  onSelectInStudio: (item: WallpaperItem) => void;
  onToggleFavorite: (id: string) => void;
  onMakeVariation: (item: WallpaperItem) => void;
  onRegenerate: (item: WallpaperItem) => void;
  onShare: (item: WallpaperItem) => void;
  onDelete: (id: string) => void;
  deletedItems: WallpaperItem[];
  onRestoreDeleted: (id: string) => Promise<void>;
  onRestoreAllDeleted: () => Promise<void>;
  onPermanentDelete: (id: string) => Promise<void>;
  onEmptyDeleted: () => Promise<void>;
  onBatchRename: (updates: Array<{ id: string; title: string }>) => Promise<void>;
  onBatchTag: (
    updates: Array<{ id: string; tags: string[] }>,
    opts?: { silent?: boolean }
  ) => Promise<void>;
  onBulkImport: (newItems: WallpaperItem[]) => Promise<void>;
  autoTagEnabled: boolean;
  onToggleAutoTag: (enabled: boolean) => void;
  onAdaptCompanion?: (
    item: WallpaperItem,
    targetDeviceId: string
  ) => Promise<WallpaperItem | null> | void;
  isAdapting?: boolean;
}

type GalleryFilter = "all" | "favorites" | "desktop" | "mobile" | "sets";
type GallerySort = "newest" | "oldest" | "title-asc" | "title-desc" | "favorites";
type RenameMode = "series" | "affix" | "individual";
type BulkActionTab = "rename" | "tag";
type TagOpMode = "add" | "remove" | "replace";

const SUGGESTED_STARTER_TAGS = [
  "nocturne",
  "cobalt",
  "oled",
  "gold-sky",
  "landscape",
  "portrait",
];

function parseTagInput(raw: string): string[] {
  const parts = raw
    .split(/[,\s]+/)
    .map((t) => t.trim().replace(/^#+/, "").toLowerCase().replace(/[^a-z0-9_-]/g, ""))
    .filter((t) => t.length > 0)
    .map((t) => t.slice(0, 24));
  return Array.from(new Set(parts));
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function GalleryView({
  items,
  activeId,
  cloudUser,
  syncingIds,
  isLiveSyncConnected,
  lastSyncAt,
  isManualSyncing,
  onManualSyncRefresh,
  onCloudSignIn,
  onCloudSignOut,
  onCloudSync,
  onUnsyncCloud,
  onOpenPublicLink,
  onSelectInStudio,
  onToggleFavorite,
  onMakeVariation,
  onRegenerate,
  onShare,
  onDelete,
  deletedItems,
  onRestoreDeleted,
  onRestoreAllDeleted,
  onPermanentDelete,
  onEmptyDeleted,
  onBatchRename,
  onBatchTag,
  onBulkImport,
  autoTagEnabled,
  onToggleAutoTag,
  onAdaptCompanion,
  isAdapting = false,
}: GalleryViewProps) {
  const [filter, setFilter] = useState<GalleryFilter>("all");
  const [sortBy, setSortBy] = useState<GallerySort>("newest");
  const [layoutMode, setLayoutMode] = useState<GalleryLayoutMode>(() =>
    loadGalleryLayoutPreference()
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTagFilter, setActiveTagFilter] = useState<string | null>(null);
  const [activePairGroupId, setActivePairGroupId] = useState<string | null>(null);
  const [adaptingPairId, setAdaptingPairId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [exportedId, setExportedId] = useState<string | null>(null);
  const [exportMenuItemId, setExportMenuItemId] = useState<string | null>(null);
  const [jpegQuickQuality, setJpegQuickQuality] = useState<number>(0.85);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);

  // AI Auto-Tag state
  const [autoTaggingIds, setAutoTaggingIds] = useState<string[]>([]);
  const [batchAutoTagProgress, setBatchAutoTagProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const autoAttemptedIdsRef = useRef<Set<string>>(new Set());
  const isMountedRef = useRef(true);

  // Multi-select & Batch Rename / Tag state
  const [selectMode, setSelectMode] = useState(false);
  const [bulkActionTab, setBulkActionTab] = useState<BulkActionTab>("rename");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [renameMode, setRenameMode] = useState<RenameMode>("series");
  const [seriesBase, setSeriesBase] = useState("Starlit Study");
  const [prefixText, setPrefixText] = useState("");
  const [suffixText, setSuffixText] = useState("");
  const [individualTitles, setIndividualTitles] = useState<Record<string, string>>({});
  const [isRenaming, setIsRenaming] = useState(false);
  const [tagOpMode, setTagOpMode] = useState<TagOpMode>("add");
  const [tagInput, setTagInput] = useState("");
  const [isTagging, setIsTagging] = useState(false);
  const [renameFeedback, setRenameFeedback] = useState<string | null>(null);

  // Export Presets state (per-device-category format & compression preferences)
  const [exportPresetsOpen, setExportPresetsOpen] = useState(false);
  const [exportPresets, setExportPresets] = useState<ExportPreset[]>(() =>
    loadExportPresets()
  );
  const [newPresetName, setNewPresetName] = useState("");
  const [newPresetCategory, setNewPresetCategory] = useState<DeviceCategory>("android");
  const [newPresetFormat, setNewPresetFormat] = useState<ExportFormat>("webp");
  const [newPresetQuality, setNewPresetQuality] = useState<number>(88);

  // Bulk Import state
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [recentImports, setRecentImports] = useState<WallpaperItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Recently Deleted state
  const [recentlyDeletedOpen, setRecentlyDeletedOpen] = useState(false);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [trashBusyId, setTrashBusyId] = useState<string | null>(null);
  const [isEmptyingTrash, setIsEmptyingTrash] = useState(false);

  const isFirstPresetsEffectRef = useRef(true);
  const isFirstLayoutEffectRef = useRef(true);
  const skipCloudPresetsSaveRef = useRef(false);
  const skipCloudLayoutSaveRef = useRef(false);
  const exportPresetsRef = useRef(exportPresets);
  exportPresetsRef.current = exportPresets;
  const layoutModeRef = useRef(layoutMode);
  layoutModeRef.current = layoutMode;

  useEffect(() => {
    if (isFirstPresetsEffectRef.current) {
      isFirstPresetsEffectRef.current = false;
      return;
    }
    if (skipCloudPresetsSaveRef.current) {
      skipCloudPresetsSaveRef.current = false;
      return;
    }
    saveExportPresets(exportPresets);
  }, [exportPresets]);

  useEffect(() => {
    if (isFirstLayoutEffectRef.current) {
      isFirstLayoutEffectRef.current = false;
      return;
    }
    if (skipCloudLayoutSaveRef.current) {
      skipCloudLayoutSaveRef.current = false;
      return;
    }
    saveGalleryLayoutPreference(layoutMode);
  }, [layoutMode]);

  useEffect(() => {
    return subscribePreferencesSync((source) => {
      if (source !== "cloud") return;
      const nextLayout = loadGalleryLayoutPreference();
      if (nextLayout !== layoutModeRef.current) {
        skipCloudLayoutSaveRef.current = true;
        setLayoutMode(nextLayout);
      }
      const nextPresets = loadExportPresets();
      if (JSON.stringify(nextPresets) !== JSON.stringify(exportPresetsRef.current)) {
        skipCloudPresetsSaveRef.current = true;
        setExportPresets(nextPresets);
      }
    });
  }, []);

  useEffect(() => {
    if (!exportMenuItemId) return;
    function handleCloseExportMenu(e: MouseEvent | KeyboardEvent) {
      if (e instanceof KeyboardEvent) {
        if (e.key === "Escape") setExportMenuItemId(null);
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target && !target.closest("[data-quick-export-menu]")) {
        setExportMenuItemId(null);
      }
    }
    document.addEventListener("mousedown", handleCloseExportMenu);
    window.addEventListener("keydown", handleCloseExportMenu);
    return () => {
      document.removeEventListener("mousedown", handleCloseExportMenu);
      window.removeEventListener("keydown", handleCloseExportMenu);
    };
  }, [exportMenuItemId]);

  // Poll local IndexedDB & cloud updates periodically while GalleryView is visible
  useEffect(() => {
    isMountedRef.current = true;
    void onManualSyncRefresh();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void onManualSyncRefresh();
      }
    }, 8000);
    return () => {
      isMountedRef.current = false;
      window.clearInterval(intervalId);
    };
  }, [onManualSyncRefresh]);

  const untaggedItems = useMemo(
    () => items.filter((item) => !item.tags || item.tags.length === 0),
    [items]
  );

  async function runAutoTagForItems(
    targetItems: WallpaperItem[],
    opts?: { silent?: boolean }
  ) {
    if (targetItems.length === 0) return;
    const isBatch = targetItems.length > 1;
    if (isBatch) {
      setBatchAutoTagProgress({ done: 0, total: targetItems.length });
    }
    if (!opts?.silent) {
      setRenameFeedback(null);
    }

    let taggedCount = 0;
    let lastAppliedTags: string[] = [];
    let lastError: string | null = null;

    for (let idx = 0; idx < targetItems.length; idx++) {
      if (!isMountedRef.current) break;
      const item = targetItems[idx];
      autoAttemptedIdsRef.current.add(item.id);
      setAutoTaggingIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));

      try {
        const thumbnailDataUrl = await encodeImageThumbnailDataUrl(item.imageUrl, 512);
        const { tags } = await requestAutoTagWallpaper({
          title: item.title,
          prompt: item.prompt,
          enhancedPrompt: item.enhancedPrompt,
          stylePreset: item.stylePreset,
          deviceCategory: item.deviceCategory,
          palette: item.palette,
          imageDataUrl: thumbnailDataUrl,
        });

        if (tags.length > 0 && isMountedRef.current) {
          await onBatchTag([{ id: item.id, tags }], { silent: opts?.silent || isBatch });
          taggedCount += 1;
          lastAppliedTags = tags;
        }
      } catch (err) {
        lastError =
          err instanceof Error
            ? err.message
            : `Could not auto-tag "${item.title}" right now.`;
      } finally {
        if (isMountedRef.current) {
          setAutoTaggingIds((prev) => prev.filter((id) => id !== item.id));
          if (isBatch) {
            setBatchAutoTagProgress({ done: idx + 1, total: targetItems.length });
          }
        }
      }
    }

    if (!isMountedRef.current) return;
    if (isBatch) {
      setBatchAutoTagProgress(null);
    }

    if (!opts?.silent) {
      if (taggedCount > 0) {
        if (targetItems.length === 1) {
          setRenameFeedback(
            `AI Auto-Tagged "${targetItems[0].title}": ${lastAppliedTags
              .map((t) => `#${t}`)
              .join(" ")}`
          );
        } else {
          setRenameFeedback(
            `AI Auto-Tagged ${taggedCount} of ${targetItems.length} wallpapers with descriptive search labels.`
          );
        }
      } else if (lastError) {
        setRenameFeedback(lastError);
      } else {
        setRenameFeedback("No new tags were returned for the selected artwork.");
      }
    }
  }

  // Automatically analyze newly generated untagged wallpapers when Auto-Tag New is active
  useEffect(() => {
    if (!autoTagEnabled || batchAutoTagProgress || autoTaggingIds.length > 0) return;
    const pendingNew = items.filter(
      (item) =>
        !item.isCurated &&
        (!item.tags || item.tags.length === 0) &&
        !autoAttemptedIdsRef.current.has(item.id)
    );
    if (pendingNew.length === 0) return;
    void runAutoTagForItems(pendingNew.slice(0, 3), { silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, autoTagEnabled, batchAutoTagProgress, autoTaggingIds.length]);

  const formattedLastSync = useMemo(() => {
    if (!lastSyncAt) return null;
    try {
      return new Date(lastSyncAt).toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch {
      return null;
    }
  }, [lastSyncAt]);

  function getActivePresetForCategory(category: DeviceCategory): ExportPreset {
    const activeMatch = exportPresets.find(
      (p) => p.deviceCategory === category && p.isActiveForCategory
    );
    if (activeMatch) return activeMatch;
    const anyMatch = exportPresets.find((p) => p.deviceCategory === category);
    if (anyMatch) return anyMatch;
    return (
      DEFAULT_EXPORT_PRESETS.find((p) => p.deviceCategory === category) ??
      DEFAULT_EXPORT_PRESETS[0]
    );
  }

  function handleSaveNewExportPreset() {
    const trimmed = newPresetName.trim();
    const categoryLabel =
      newPresetCategory === "windows"
        ? "Windows"
        : newPresetCategory === "android"
          ? "Android"
          : "Custom";
    const fmtLabel =
      newPresetFormat === "jpeg" ? "JPG" : newPresetFormat.toUpperCase();
    const fallbackName =
      newPresetFormat === "png"
        ? `${categoryLabel} Lossless PNG`
        : `${categoryLabel} ${fmtLabel} ${newPresetQuality}%`;

    const created: ExportPreset = {
      id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: (trimmed || fallbackName).slice(0, 48),
      deviceCategory: newPresetCategory,
      format: newPresetFormat,
      quality: newPresetFormat === "png" ? 1 : Math.round(newPresetQuality) / 100,
      isActiveForCategory: true,
    };

    setExportPresets((prev) => [
      created,
      ...prev.map((p) =>
        p.deviceCategory === created.deviceCategory
          ? { ...p, isActiveForCategory: false }
          : p
      ),
    ]);
    setNewPresetName("");
    setRenameFeedback(
      `Saved export preset "${created.name}" as active for ${categoryLabel} wallpapers.`
    );
  }

  function handleActivatePreset(preset: ExportPreset) {
    setExportPresets((prev) =>
      prev.map((p) =>
        p.deviceCategory === preset.deviceCategory
          ? { ...p, isActiveForCategory: p.id === preset.id }
          : p
      )
    );
    const categoryLabel =
      preset.deviceCategory === "windows"
        ? "Windows"
        : preset.deviceCategory === "android"
          ? "Android"
          : "Custom";
    setRenameFeedback(`Active ${categoryLabel} download preset set to "${preset.name}".`);
  }

  function handleDeletePreset(preset: ExportPreset) {
    setExportPresets((prev) => {
      const remaining = prev.filter((p) => p.id !== preset.id);
      if (remaining.length === 0) return [...DEFAULT_EXPORT_PRESETS];
      if (preset.isActiveForCategory) {
        const replacement = remaining.find(
          (p) => p.deviceCategory === preset.deviceCategory
        );
        if (replacement) {
          return remaining.map((p) =>
            p.id === replacement.id ? { ...p, isActiveForCategory: true } : p
          );
        }
      }
      return remaining;
    });
  }

  function handleResetDefaultPresets() {
    setExportPresets([...DEFAULT_EXPORT_PRESETS]);
    setRenameFeedback("Restored default Export Presets for Windows, Android, and Custom.");
  }

  const allLibraryTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      for (const tag of item.tags ?? []) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [items]);

  const pairGroupsMap = useMemo(() => {
    const groups = new Map<string, WallpaperItem[]>();
    for (const item of items) {
      if (!item.pairGroupId) continue;
      const list = groups.get(item.pairGroupId);
      if (list) list.push(item);
      else groups.set(item.pairGroupId, [item]);
    }
    for (const [key, groupItems] of groups.entries()) {
      if (groupItems.length < 2) {
        groups.delete(key);
        continue;
      }
      groupItems.sort((a, b) => {
        const aLandscape = a.targetWidth >= a.targetHeight ? 0 : 1;
        const bLandscape = b.targetWidth >= b.targetHeight ? 0 : 1;
        if (aLandscape !== bLandscape) return aLandscape - bLandscape;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    }
    return groups;
  }, [items]);

  const linkedSetCount = pairGroupsMap.size;

  const activePairGroupItems = useMemo(() => {
    if (!activePairGroupId) return [];
    return pairGroupsMap.get(activePairGroupId) ?? [];
  }, [pairGroupsMap, activePairGroupId]);

  const filtered = useMemo(() => {
    const rawTokens = searchQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    const matching = items.filter((item) => {
      if (filter === "favorites" && !item.favorite) return false;
      if (filter === "desktop" && item.targetWidth < item.targetHeight) return false;
      if (filter === "mobile" && item.targetHeight <= item.targetWidth) return false;
      if (
        filter === "sets" &&
        (pairGroupsMap.get(item.pairGroupId ?? "")?.length ?? 0) < 2
      ) {
        return false;
      }
      if (activePairGroupId && item.pairGroupId !== activePairGroupId) {
        return false;
      }
      if (activeTagFilter && !(item.tags ?? []).includes(activeTagFilter)) {
        return false;
      }
      if (rawTokens.length > 0) {
        const lowerTitle = item.title.toLowerCase();
        const lowerTags = (item.tags ?? []).map((t) => t.toLowerCase());
        const matchesAllTokens = rawTokens.every((rawToken) => {
          if (rawToken.startsWith("#")) {
            const tagToken = rawToken.slice(1);
            if (!tagToken) return lowerTags.length > 0;
            return lowerTags.some((tag) => tag.includes(tagToken));
          }
          return (
            lowerTitle.includes(rawToken) ||
            lowerTags.some((tag) => tag.includes(rawToken))
          );
        });
        if (!matchesAllTokens) return false;
      }
      return true;
    });

    const sorted = [...matching];
    sorted.sort((a, b) => {
      if (sortBy === "oldest") {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (sortBy === "title-asc") {
        return a.title.localeCompare(b.title);
      }
      if (sortBy === "title-desc") {
        return b.title.localeCompare(a.title);
      }
      if (sortBy === "favorites") {
        if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return sorted;
  }, [
    items,
    filter,
    activeTagFilter,
    activePairGroupId,
    pairGroupsMap,
    searchQuery,
    sortBy,
  ]);

  const selectedItems = useMemo(
    () => items.filter((item) => selectedIds.includes(item.id)),
    [items, selectedIds]
  );

  const parsedInputTags = useMemo(() => parseTagInput(tagInput), [tagInput]);

  const selectedExistingTags = useMemo(() => {
    const set = new Set<string>();
    for (const item of selectedItems) {
      for (const t of item.tags ?? []) set.add(t);
    }
    return Array.from(set).sort();
  }, [selectedItems]);

  const tagPreview = useMemo(() => {
    return selectedItems.map((item) => {
      const current = item.tags ?? [];
      let nextTags = current;
      if (tagOpMode === "add") {
        nextTags = Array.from(new Set([...current, ...parsedInputTags]));
      } else if (tagOpMode === "remove") {
        nextTags = current.filter((t) => !parsedInputTags.includes(t));
      } else {
        nextTags = [...parsedInputTags];
      }
      const changed =
        nextTags.length !== current.length ||
        nextTags.some((t, idx) => t !== current[idx]);
      return {
        id: item.id,
        title: item.title,
        oldTags: current,
        newTags: nextTags,
        changed,
      };
    });
  }, [selectedItems, tagOpMode, parsedInputTags]);

  const canApplyTags =
    selectedItems.length > 0 &&
    (tagOpMode === "replace" || parsedInputTags.length > 0) &&
    tagPreview.some((entry) => entry.changed);

  // Preview computed titles for each selected item
  const renamePreview = useMemo(() => {
    return selectedItems.map((item, idx) => {
      let nextTitle = item.title;
      if (renameMode === "series") {
        const base = seriesBase.trim();
        if (base) {
          if (selectedItems.length === 1) {
            nextTitle = base;
          } else {
            const num = String(idx + 1).padStart(2, "0");
            nextTitle = `${base} ${num}`;
          }
        }
      } else if (renameMode === "affix") {
        const pre = prefixText.trimStart();
        const suf = suffixText.trimEnd();
        nextTitle = `${pre}${item.title}${suf}`.trim();
      } else {
        nextTitle = (individualTitles[item.id] ?? item.title).trim();
      }
      return {
        id: item.id,
        oldTitle: item.title,
        newTitle: nextTitle.slice(0, 80),
      };
    });
  }, [selectedItems, renameMode, seriesBase, prefixText, suffixText, individualTitles]);

  const canApplyRename =
    selectedItems.length > 0 &&
    renamePreview.every((entry) => entry.newTitle.trim().length > 0) &&
    renamePreview.some((entry) => entry.newTitle !== entry.oldTitle);

  function toggleSelectMode() {
    setSelectMode((prev) => {
      const next = !prev;
      if (next) {
        setExportPresetsOpen(false);
        setBulkImportOpen(false);
        setRecentlyDeletedOpen(false);
        setConfirmEmptyTrash(false);
      } else {
        setSelectedIds([]);
      }
      setRenameFeedback(null);
      return next;
    });
  }

  function toggleExportPresetsPanel() {
    setExportPresetsOpen((prev) => {
      const next = !prev;
      if (next) {
        setSelectMode(false);
        setSelectedIds([]);
        setBulkImportOpen(false);
        setRecentlyDeletedOpen(false);
        setConfirmEmptyTrash(false);
      }
      setRenameFeedback(null);
      return next;
    });
  }

  function toggleBulkImportPanel() {
    setBulkImportOpen((prev) => {
      const next = !prev;
      if (next) {
        setSelectMode(false);
        setSelectedIds([]);
        setExportPresetsOpen(false);
        setRecentlyDeletedOpen(false);
        setConfirmEmptyTrash(false);
      }
      setRenameFeedback(null);
      return next;
    });
  }

  function toggleRecentlyDeletedPanel() {
    setRecentlyDeletedOpen((prev) => {
      const next = !prev;
      if (next) {
        setSelectMode(false);
        setSelectedIds([]);
        setExportPresetsOpen(false);
        setBulkImportOpen(false);
      }
      setConfirmEmptyTrash(false);
      setRenameFeedback(null);
      return next;
    });
  }

  async function handleRestoreSingle(item: WallpaperItem) {
    if (trashBusyId || isEmptyingTrash) return;
    setTrashBusyId(item.id);
    try {
      await onRestoreDeleted(item.id);
      setRenameFeedback(`Restored "${item.title}" to your gallery.`);
    } finally {
      setTrashBusyId(null);
    }
  }

  async function handlePermanentDeleteSingle(item: WallpaperItem) {
    if (trashBusyId || isEmptyingTrash) return;
    setTrashBusyId(item.id);
    try {
      await onPermanentDelete(item.id);
      setConfirmEmptyTrash(false);
      setRenameFeedback(`Permanently deleted "${item.title}".`);
    } finally {
      setTrashBusyId(null);
    }
  }

  async function handleRestoreAllTrash() {
    if (deletedItems.length === 0 || isEmptyingTrash) return;
    setIsEmptyingTrash(true);
    try {
      const count = deletedItems.length;
      await onRestoreAllDeleted();
      setConfirmEmptyTrash(false);
      setRenameFeedback(
        `Restored all ${count} wallpaper${count === 1 ? "" : "s"} to your gallery.`
      );
    } finally {
      setIsEmptyingTrash(false);
    }
  }

  async function handleConfirmEmptyTrash() {
    if (deletedItems.length === 0 || isEmptyingTrash) return;
    setIsEmptyingTrash(true);
    try {
      const count = deletedItems.length;
      await onEmptyDeleted();
      setConfirmEmptyTrash(false);
      setRenameFeedback(
        `Emptied Recently Deleted (${count} wallpaper${count === 1 ? "" : "s"} permanently removed).`
      );
    } finally {
      setIsEmptyingTrash(false);
    }
  }

  async function processBulkFiles(fileList: FileList | File[]) {
    const candidates = Array.from(fileList).filter(isSupportedImageFile);
    if (candidates.length === 0) {
      setRenameFeedback(
        "No supported image files found. Please select PNG, JPG, WebP, GIF, or AVIF files."
      );
      return;
    }

    setIsImporting(true);
    setImportProgress({ done: 0, total: candidates.length });
    setRenameFeedback(null);

    const imported: WallpaperItem[] = [];
    let failedCount = 0;

    for (let i = 0; i < candidates.length; i++) {
      try {
        const item = await importLocalImageFile(candidates[i], i);
        imported.push(item);
      } catch {
        failedCount += 1;
      }
      setImportProgress({ done: i + 1, total: candidates.length });
    }

    try {
      if (imported.length > 0) {
        await onBulkImport(imported);
        setRecentImports(imported);
        const failNote =
          failedCount > 0 ? ` (${failedCount} skipped due to decode error)` : "";
        setRenameFeedback(
          `Imported ${imported.length} wallpaper${
            imported.length === 1 ? "" : "s"
          } with auto-generated titles, styles, device targets, and 5-color palettes${failNote}.`
        );
      } else {
        setRenameFeedback("Could not decode the selected image files.");
      }
    } finally {
      setIsImporting(false);
      setImportProgress(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  function toggleItemSelected(item: WallpaperItem) {
    setRenameFeedback(null);
    setSelectedIds((prev) => {
      const exists = prev.includes(item.id);
      if (exists) {
        return prev.filter((id) => id !== item.id);
      }
      setIndividualTitles((map) =>
        map[item.id] !== undefined ? map : { ...map, [item.id]: item.title }
      );
      return [...prev, item.id];
    });
  }

  function handleSelectAllVisible() {
    setRenameFeedback(null);
    const visibleIds = filtered.map((i) => i.id);
    setSelectedIds(visibleIds);
    setIndividualTitles((prev) => {
      const next = { ...prev };
      for (const item of filtered) {
        if (next[item.id] === undefined) next[item.id] = item.title;
      }
      return next;
    });
  }

  function handleClearSelection() {
    setSelectedIds([]);
    setRenameFeedback(null);
  }

  async function handleApplyBatchRename() {
    if (!canApplyRename || isRenaming) return;
    setIsRenaming(true);
    setRenameFeedback(null);
    try {
      const updates = renamePreview.map((r) => ({ id: r.id, title: r.newTitle }));
      await onBatchRename(updates);
      setRenameFeedback(
        `Updated ${updates.length} wallpaper title${updates.length === 1 ? "" : "s"} in the database.`
      );
      setSelectedIds([]);
      setSelectMode(false);
    } finally {
      setIsRenaming(false);
    }
  }

  function handleAppendTagToken(tag: string) {
    const clean = tag.trim().replace(/^#+/, "").toLowerCase();
    if (!clean) return;
    const current = parseTagInput(tagInput);
    if (current.includes(clean)) {
      setTagInput(current.filter((t) => t !== clean).join(", "));
    } else {
      setTagInput([...current, clean].join(", "));
    }
  }

  async function handleApplyBatchTag() {
    if (!canApplyTags || isTagging) return;
    setIsTagging(true);
    setRenameFeedback(null);
    try {
      const updates = tagPreview.map((entry) => ({
        id: entry.id,
        tags: entry.newTags,
      }));
      await onBatchTag(updates);
      setRenameFeedback(
        `Updated labels on ${updates.length} wallpaper${
          updates.length === 1 ? "" : "s"
        } in the database.`
      );
      setTagInput("");
    } finally {
      setIsTagging(false);
    }
  }

  async function handleQuickDownload(
    item: WallpaperItem,
    overrideFormat?: ExportFormat,
    overrideQuality?: number
  ) {
    setDownloadingId(item.id);
    setExportMenuItemId(null);
    const preset = getActivePresetForCategory(item.deviceCategory);
    const usedFormat: ExportFormat = overrideFormat ?? preset.format;
    const usedQuality =
      usedFormat === "png"
        ? 1
        : typeof overrideQuality === "number"
          ? overrideQuality
          : overrideFormat
            ? overrideFormat === "jpeg"
              ? jpegQuickQuality
              : 0.9
            : preset.quality;

    try {
      const blob = await exportWallpaperBlob(
        item.imageUrl,
        item.targetWidth,
        item.targetHeight,
        DEFAULT_POST_PROCESS,
        usedFormat,
        usedQuality
      );
      triggerBlobDownload(
        blob,
        buildSafeFilename(item.title, item.targetWidth, item.targetHeight, usedFormat)
      );
      const fmtLabel = usedFormat === "jpeg" ? "JPEG" : usedFormat.toUpperCase();
      const qualityNote =
        usedFormat === "png" ? "Lossless" : `${Math.round(usedQuality * 100)}% quality`;
      const sizeLabel = formatFileSize(blob.size);
      setExportedId(item.id);
      setTimeout(() => {
        setExportedId((curr) => (curr === item.id ? null : curr));
      }, 1800);
      setRenameFeedback(
        overrideFormat
          ? `Downloaded "${item.title}" as ${fmtLabel} (${item.targetWidth}×${item.targetHeight} · ${qualityNote} · ${sizeLabel}).`
          : `Quick exported "${item.title}" using "${preset.name}" (${fmtLabel} · ${qualityNote} · ${sizeLabel}).`
      );
    } catch (err) {
      setRenameFeedback(
        err instanceof Error ? err.message : `Could not export "${item.title}" right now.`
      );
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleCopyCloudLink(item: WallpaperItem) {
    if (!item.cloudUrl) return;
    await navigator.clipboard.writeText(item.cloudUrl);
    setCopiedLinkId(item.id);
    setRenameFeedback(`Copied permanent public URL for "${item.title}".`);
    setTimeout(() => {
      setCopiedLinkId((curr) => (curr === item.id ? null : curr));
    }, 1800);
  }

  async function handleCardCloudSync(item: WallpaperItem) {
    try {
      const publicUrl = await onCloudSync(item);
      if (publicUrl) {
        try {
          await navigator.clipboard.writeText(publicUrl);
          setCopiedLinkId(item.id);
          setTimeout(() => {
            setCopiedLinkId((curr) => (curr === item.id ? null : curr));
          }, 2200);
          setRenameFeedback(
            `Cloud-synced "${item.title}" and copied its permanent link to your clipboard.`
          );
        } catch {
          setRenameFeedback(`Cloud-synced "${item.title}". Permanent public URL is ready below.`);
        }
      }
    } catch (err) {
      setRenameFeedback(
        err instanceof Error ? err.message : "Could not cloud-sync this wallpaper right now."
      );
    }
  }

  async function handleGalleryAdaptCompanion(
    item: WallpaperItem,
    targetDeviceId: string
  ) {
    if (!onAdaptCompanion || isAdapting || adaptingPairId) return;
    setAdaptingPairId(item.id);
    setRenameFeedback(null);
    try {
      const created = await onAdaptCompanion(item, targetDeviceId);
      if (created && isMountedRef.current) {
        if (created.pairGroupId) {
          setActivePairGroupId(created.pairGroupId);
        }
        setRenameFeedback(
          `AI recomposed "${created.title}" (${created.targetWidth}×${created.targetHeight}) and linked it to your set.`
        );
      }
    } finally {
      if (isMountedRef.current) {
        setAdaptingPairId(null);
      }
    }
  }

  async function handleDownloadSet(groupItems: WallpaperItem[]) {
    for (const entry of groupItems) {
      await handleQuickDownload(entry);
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
            Your generated wallpapers and curated night-sky studies, cached locally and ready for permanent cloud sharing.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
            {cloudUser ? (
              <>
                <span className="inline-flex items-center gap-1.5 font-medium text-blue-900 dark:text-amber-200">
                  <Cloud className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                  <span>
                    Cloud Sync connected as{" "}
                    {cloudUser.displayName || cloudUser.email || "Google Account"}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void onCloudSignOut()}
                  className="inline-flex items-center gap-1 text-slate-500 dark:text-blue-200/70 hover:text-slate-900 dark:hover:text-white hover:underline cursor-pointer"
                >
                  <LogOut className="h-3 w-3" />
                  <span>Sign out</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void onCloudSignIn()}
                className="inline-flex items-center gap-1.5 font-semibold text-blue-800 dark:text-amber-300 hover:underline cursor-pointer"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                <span>Sign in with Google to sync &amp; generate permanent public URLs</span>
              </button>
            )}

            <span aria-hidden="true" className="text-slate-300 dark:text-blue-300/25">
              ·
            </span>
            <span className="text-slate-500 dark:text-blue-200/70">
              {isLiveSyncConnected
                ? "Firestore live listener active"
                : "Cross-session polling active"}
              {formattedLastSync ? ` · Updated ${formattedLastSync}` : ""}
            </span>
            <button
              type="button"
              disabled={isManualSyncing}
              onClick={() => void onManualSyncRefresh()}
              className="inline-flex items-center gap-1 font-semibold text-blue-800 dark:text-amber-300 hover:underline disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-3 w-3 ${isManualSyncing ? "animate-spin" : ""}`}
              />
              <span>{isManualSyncing ? "Syncing..." : "Sync now"}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
                { id: "sets", label: `Sets (${linkedSetCount})` },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setFilter(tab.id);
                    if (tab.id === "all") setActivePairGroupId(null);
                  }}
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

          {selectMode && (
            <button
              type="button"
              onClick={toggleSelectMode}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-800 dark:border-amber-400 bg-blue-50 dark:bg-[#172a61] px-3 py-2 text-xs font-semibold text-blue-950 dark:text-amber-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <X className="h-3.5 w-3.5" />
              <span>Done Selecting</span>
            </button>
          )}

          {batchAutoTagProgress && (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-blue-900 dark:bg-amber-400 px-3 py-2 text-xs font-semibold text-white dark:text-[#071029] whitespace-nowrap shrink-0">
              <Wand2 className="h-3.5 w-3.5 animate-pulse" />
              <span>
                Tagging {batchAutoTagProgress.done}/{batchAutoTagProgress.total}...
              </span>
            </span>
          )}

          <DropdownMenu
            label="Library"
            icon={<SlidersHorizontal className="h-3.5 w-3.5" />}
            badgeCount={
              (bulkImportOpen ? 1 : 0) +
              (exportPresetsOpen ? 1 : 0) +
              (recentlyDeletedOpen ? 1 : 0) +
              (untaggedItems.length > 0 && !batchAutoTagProgress ? 0 : 0)
            }
            align="right"
            menuWidthClass="w-72"
            ariaLabel="Library tools and settings"
          >
            {(close) => (
              <div className="flex flex-col gap-0.5 py-0.5">
                <p className="px-2.5 pt-1 pb-1 text-[11px] font-medium text-slate-500 dark:text-blue-200/65">
                  Organize
                </p>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    close();
                    toggleSelectMode();
                  }}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
                    selectMode
                      ? "bg-blue-50 dark:bg-[#172a61] text-blue-950 dark:text-amber-200"
                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#132351]"
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <CheckSquare className="h-3.5 w-3.5 text-blue-700 dark:text-amber-400" />
                    <span>{selectMode ? "Exit Bulk Actions" : "Bulk Actions"}</span>
                  </span>
                  <span className="text-[11px] font-normal text-slate-500 dark:text-blue-200/60">
                    Rename / Tag
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    close();
                    toggleBulkImportPanel();
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
                    bulkImportOpen
                      ? "bg-blue-50 dark:bg-[#172a61] text-blue-950 dark:text-amber-200"
                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#132351]"
                  }`}
                >
                  <Upload className="h-3.5 w-3.5 text-blue-700 dark:text-amber-400" />
                  <span>Bulk Import Images</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    close();
                    toggleExportPresetsPanel();
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
                    exportPresetsOpen
                      ? "bg-blue-50 dark:bg-[#172a61] text-blue-950 dark:text-amber-200"
                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#132351]"
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-blue-700 dark:text-amber-400" />
                  <span>Export Presets</span>
                </button>

                <div className="my-1 border-t border-slate-200/80 dark:border-blue-300/12" />
                <p className="px-2.5 pt-0.5 pb-1 text-[11px] font-medium text-slate-500 dark:text-blue-200/65">
                  AI Tagging
                </p>

                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={autoTagEnabled}
                  onClick={() => onToggleAutoTag(!autoTagEnabled)}
                  className="flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#132351] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Wand2 className="h-3.5 w-3.5 text-blue-700 dark:text-amber-400" />
                    <span>Auto-Tag on Generate</span>
                  </span>
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      autoTagEnabled
                        ? "border-blue-800 dark:border-amber-400 bg-blue-900 dark:bg-amber-400 text-white dark:text-[#071029]"
                        : "border-slate-300 dark:border-blue-300/30"
                    }`}
                  >
                    {autoTagEnabled && <Check className="h-3 w-3" />}
                  </span>
                </button>

                {untaggedItems.length > 0 && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={batchAutoTagProgress !== null}
                    onClick={() => {
                      close();
                      void runAutoTagForItems(untaggedItems);
                    }}
                    className="flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-blue-900 dark:text-amber-300 hover:bg-blue-50 dark:hover:bg-[#172a61] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Wand2 className="h-3.5 w-3.5" />
                      <span>Auto-Tag Untagged</span>
                    </span>
                    <span className="font-mono-spec text-[11px] opacity-80">
                      {untaggedItems.length}
                    </span>
                  </button>
                )}

                <div className="my-1 border-t border-slate-200/80 dark:border-blue-300/12" />
                <p className="px-2.5 pt-0.5 pb-1 text-[11px] font-medium text-slate-500 dark:text-blue-200/65">
                  Maintenance
                </p>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    close();
                    toggleRecentlyDeletedPanel();
                  }}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
                    recentlyDeletedOpen
                      ? "bg-blue-50 dark:bg-[#172a61] text-blue-950 dark:text-amber-200"
                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#132351]"
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Trash2 className="h-3.5 w-3.5 text-slate-500 dark:text-blue-200/70" />
                    <span>Recently Deleted</span>
                  </span>
                  <span className="font-mono-spec text-[11px] text-slate-500 dark:text-blue-200/65">
                    {deletedItems.length}
                  </span>
                </button>
              </div>
            )}
          </DropdownMenu>
        </div>
      </div>

      {/* Search, Sort & Tag Filter Bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5 min-w-[260px]">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 dark:text-blue-200/55" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && searchQuery) {
                  e.preventDefault();
                  setSearchQuery("");
                }
              }}
              placeholder="Search wallpapers by title or #tags..."
              aria-label="Search wallpapers by title or tags"
              className="w-full rounded-xl border border-slate-200 dark:border-blue-300/20 bg-white/90 dark:bg-[#0c1738] pl-9 pr-24 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-blue-200/45 focus:border-blue-700 dark:focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-blue-700/15 dark:focus:ring-amber-400/20"
            />
            {searchQuery && (
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                <span className="font-mono-spec text-[10px] font-semibold text-slate-500 dark:text-blue-200/75">
                  {filtered.length}/{items.length}
                </span>
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-blue-300/20 bg-white/90 dark:bg-[#0c1738] px-2.5 py-1.5">
            <ArrowUpDown className="h-3.5 w-3.5 text-slate-500 dark:text-amber-400 shrink-0" />
            <label htmlFor="gallery-sort-select" className="sr-only">
              Sort wallpapers
            </label>
            <select
              id="gallery-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as GallerySort)}
              className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
            >
              <option value="newest" className="bg-white dark:bg-[#0c1738]">
                Newest first
              </option>
              <option value="oldest" className="bg-white dark:bg-[#0c1738]">
                Oldest first
              </option>
              <option value="title-asc" className="bg-white dark:bg-[#0c1738]">
                Title (A–Z)
              </option>
              <option value="title-desc" className="bg-white dark:bg-[#0c1738]">
                Title (Z–A)
              </option>
              <option value="favorites" className="bg-white dark:bg-[#0c1738]">
                Favorites first
              </option>
            </select>
          </div>

          <div
            role="group"
            aria-label="Gallery layout"
            className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200 dark:border-blue-300/20 bg-slate-100 dark:bg-[#09122e] p-1"
          >
            <button
              type="button"
              onClick={() => setLayoutMode("standard")}
              aria-pressed={layoutMode === "standard"}
              title="Detailed card layout"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                layoutMode === "standard"
                  ? "bg-white dark:bg-[#172a61] text-blue-950 dark:text-amber-300 shadow-sm"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Standard</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode("masonry")}
              aria-pressed={layoutMode === "masonry"}
              title="Compact masonry grid showing more wallpapers at once"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                layoutMode === "masonry"
                  ? "bg-white dark:bg-[#172a61] text-blue-950 dark:text-amber-300 shadow-sm"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <LayoutPanelLeft className="h-3.5 w-3.5" />
              <span>Masonry</span>
            </button>
          </div>
        </div>

        {allLibraryTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Filter by tag">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-blue-200/70 mr-1">
              <Tag className="h-3 w-3 text-amber-500 dark:text-amber-400" />
              <span>Tags:</span>
            </span>
            <button
              type="button"
              onClick={() => setActiveTagFilter(null)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                activeTagFilter === null
                  ? "border-blue-800 dark:border-amber-400 bg-blue-50 dark:bg-[#172a61] text-blue-950 dark:text-amber-200"
                  : "border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] text-slate-600 dark:text-slate-300 hover:border-slate-300"
              }`}
            >
              All
            </button>
            {allLibraryTags.map(({ tag, count }) => {
              const active = activeTagFilter === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setActiveTagFilter(active ? null : tag)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? "border-blue-800 dark:border-amber-400 bg-blue-50 dark:bg-[#172a61] text-blue-950 dark:text-amber-200"
                      : "border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-blue-300/35"
                  }`}
                >
                  #{tag} ({count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {activePairGroupItems.length > 0 && (() => {
        const hasDesktop = activePairGroupItems.some(
          (entry) => entry.targetWidth >= entry.targetHeight
        );
        const hasPhone = activePairGroupItems.some(
          (entry) => entry.targetHeight > entry.targetWidth
        );
        const seedItem = activePairGroupItems[0];
        return (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-800/25 dark:border-amber-400/35 bg-blue-50/75 dark:bg-[#0e1b42] px-4 py-3">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <Link2 className="h-4 w-4 text-blue-800 dark:text-amber-400 shrink-0" />
              <span className="font-display text-sm font-bold text-slate-900 dark:text-amber-100">
                Linked Set · {activePairGroupItems.length} Wallpapers
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-blue-300/30">
                ·
              </span>
              <span className="text-slate-600 dark:text-blue-200/80">
                {hasDesktop && hasPhone
                  ? "Matched desktop & phone set"
                  : hasDesktop
                    ? "Desktop sizes & variations"
                    : "Phone sizes & variations"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onAdaptCompanion && !hasPhone && seedItem && (
                <button
                  type="button"
                  disabled={isAdapting || Boolean(adaptingPairId)}
                  onClick={() => void handleGalleryAdaptCompanion(seedItem, "android-fhd")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-900 dark:bg-amber-400 px-3 py-1.5 text-xs font-bold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 disabled:opacity-55 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Smartphone className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {adaptingPairId === seedItem.id || isAdapting
                      ? "Recomposing..."
                      : "AI Adapt Phone (1080×2400)"}
                  </span>
                </button>
              )}

              {onAdaptCompanion && !hasDesktop && seedItem && (
                <button
                  type="button"
                  disabled={isAdapting || Boolean(adaptingPairId)}
                  onClick={() => void handleGalleryAdaptCompanion(seedItem, "win-qhd")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-900 dark:bg-amber-400 px-3 py-1.5 text-xs font-bold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 disabled:opacity-55 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Monitor className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {adaptingPairId === seedItem.id || isAdapting
                      ? "Recomposing..."
                      : "AI Adapt Desktop (2560×1440)"}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={downloadingId !== null}
                onClick={() => void handleDownloadSet(activePairGroupItems)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-blue-300/25 bg-white dark:bg-[#13224f] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-amber-200 hover:border-amber-400/60 disabled:opacity-55 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>Download All ({activePairGroupItems.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActivePairGroupId(null)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-blue-300/20 px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-blue-200/80 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <X className="h-3.5 w-3.5 shrink-0" />
                <span>Show All</span>
              </button>
            </div>
          </div>
        );
      })()}

      {renameFeedback && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-blue-700/25 dark:border-amber-400/35 bg-blue-50 dark:bg-amber-400/10 px-4 py-2.5 text-xs font-medium text-blue-950 dark:text-amber-100"
        >
          {renameFeedback}
        </div>
      )}

      {/* Bulk Import Workbench */}
      {bulkImportOpen && (
        <div className="mt-5 rounded-2xl border border-slate-200 dark:border-blue-300/20 bg-white/95 dark:bg-[#0c1738]/95 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 dark:border-blue-300/12 pb-3.5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-amber-50">
                Bulk Import Local Wallpapers
              </h2>
              <p className="text-xs text-slate-600 dark:text-blue-200/75">
                Select multiple images from your device. StarryWalls automatically generates titles, matching device targets, painterly style tags, prompts, and 5-color palettes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBulkImportOpen(false)}
              aria-label="Close bulk import panel"
              className="rounded-lg border border-slate-200 dark:border-blue-300/20 p-1.5 text-slate-500 hover:text-slate-900 dark:text-blue-200/75 dark:hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/*"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void processBulkFiles(e.target.files);
              }
            }}
            className="hidden"
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFiles(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setIsDraggingFiles(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFiles(false);
              if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                void processBulkFiles(e.dataTransfer.files);
              }
            }}
            className={`mt-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
              isDraggingFiles
                ? "border-amber-400 bg-amber-50/60 dark:bg-amber-400/10"
                : "border-slate-300 dark:border-blue-300/25 bg-slate-50/75 dark:bg-[#081028]"
            }`}
          >
            <ImagePlus className="h-8 w-8 text-blue-800 dark:text-amber-400" />
            <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-amber-50">
              {isImporting && importProgress
                ? `Analyzing & importing ${importProgress.done} of ${importProgress.total} image${
                    importProgress.total === 1 ? "" : "s"
                  }...`
                : "Drop local image files here, or browse from your device"}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-blue-200/70">
              Supports PNG, JPG, WebP, GIF, and AVIF · Multi-select enabled
            </p>
            <button
              type="button"
              disabled={isImporting}
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-900 dark:bg-amber-400 px-4 py-2.5 text-xs font-bold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{isImporting ? "Importing..." : "Select Images from Device"}</span>
            </button>
          </div>

          {recentImports.length > 0 && (
            <div className="mt-4 border-t border-slate-200/70 dark:border-blue-300/12 pt-4">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-semibold tracking-wide text-slate-800 dark:text-amber-100">
                  Last Imported Batch ({recentImports.length}) — Auto-Generated Metadata
                </span>
                <button
                  type="button"
                  onClick={() => setRecentImports([])}
                  className="text-[11px] text-slate-500 dark:text-blue-200/70 hover:underline cursor-pointer"
                >
                  Clear list
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {recentImports.map((imp) => (
                  <button
                    key={imp.id}
                    type="button"
                    onClick={() => onSelectInStudio(imp)}
                    className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-blue-300/15 bg-slate-50/75 dark:bg-[#09122e] p-2.5 text-left hover:border-amber-500/60 transition-colors cursor-pointer"
                  >
                    <img
                      src={imp.imageUrl}
                      alt={imp.title}
                      className="h-12 w-16 rounded-lg object-cover shrink-0 bg-slate-900"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-amber-50 truncate">
                        {imp.title}
                      </p>
                      <p className="text-[10px] text-slate-600 dark:text-blue-200/75 truncate">
                        {imp.stylePreset} · {imp.targetWidth}×{imp.targetHeight}
                      </p>
                      {imp.palette && imp.palette.length > 0 && (
                        <div className="mt-1 flex items-center gap-1" aria-hidden="true">
                          {imp.palette.map((hex) => (
                            <span
                              key={hex}
                              style={{ backgroundColor: hex }}
                              className="h-2.5 w-2.5 rounded-xs ring-1 ring-black/15"
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Export Presets Workbench */}
      {exportPresetsOpen && (
        <div className="mt-5 rounded-2xl border border-slate-200 dark:border-blue-300/20 bg-white/95 dark:bg-[#0c1738]/95 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 dark:border-blue-300/12 pb-3.5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-amber-50">
                Export Presets
              </h2>
              <p className="text-xs text-slate-600 dark:text-blue-200/75">
                Configure preferred file formats and compression per device category. Active presets are automatically used by card Download buttons.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetDefaultPresets}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-blue-300/20 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#13224f] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Defaults</span>
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Create Preset Form */}
            <div className="lg:col-span-5 flex flex-col gap-3.5 rounded-xl border border-slate-200/80 dark:border-blue-300/12 bg-slate-50/75 dark:bg-[#081028] p-4">
              <span className="text-xs font-semibold tracking-wide text-slate-800 dark:text-amber-100">
                Create Custom Export Preset
              </span>

              <div>
                <label
                  htmlFor="export-preset-name"
                  className="block text-[11px] font-medium text-slate-600 dark:text-blue-200/75 mb-1"
                >
                  Preset Name
                </label>
                <input
                  id="export-preset-name"
                  type="text"
                  maxLength={48}
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  placeholder="e.g., OLED Compact WebP 85%"
                  className="w-full rounded-lg border border-slate-200 dark:border-blue-300/20 bg-white dark:bg-[#0c1738] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-700 dark:focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-[11px] font-medium text-slate-600 dark:text-blue-200/75 mb-1">
                  Device Category
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "windows", label: "Windows", Icon: Monitor },
                      { id: "android", label: "Android", Icon: Smartphone },
                      { id: "custom", label: "Custom", Icon: SlidersHorizontal },
                    ] as const
                  ).map(({ id, label, Icon }) => {
                    const active = newPresetCategory === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setNewPresetCategory(id)}
                        className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? "border-blue-800 dark:border-amber-400 bg-blue-50 dark:bg-[#172a61] text-blue-950 dark:text-amber-200"
                            : "border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="block text-[11px] font-medium text-slate-600 dark:text-blue-200/75 mb-1">
                  File Format
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["png", "jpeg", "webp"] as ExportFormat[]).map((fmt) => {
                    const active = newPresetFormat === fmt;
                    return (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setNewPresetFormat(fmt)}
                        className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? "border-blue-800 dark:border-amber-400 bg-blue-50 dark:bg-[#172a61] text-blue-950 dark:text-amber-200"
                            : "border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        {fmt === "jpeg" ? "JPG" : fmt.toUpperCase()}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-600 dark:text-blue-200/80 mb-1">
                  <span>Compression Quality</span>
                  <span className="font-mono-spec">
                    {newPresetFormat === "png" ? "Lossless (100%)" : `${newPresetQuality}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={100}
                  step={2}
                  disabled={newPresetFormat === "png"}
                  value={newPresetFormat === "png" ? 100 : newPresetQuality}
                  onChange={(e) => setNewPresetQuality(Number(e.target.value))}
                  className="starry-slider w-full bg-slate-200 dark:bg-[#192b63] disabled:opacity-45"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-blue-200/65">
                  {newPresetFormat === "png"
                    ? "PNG is always pixel-lossless."
                    : "Lower quality shrinks file size; 85–94% keeps brushwork crisp."}
                </p>
              </div>

              <button
                type="button"
                onClick={handleSaveNewExportPreset}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-900 dark:bg-amber-400 px-4 py-2.5 text-xs font-bold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Save &amp; Activate Preset</span>
              </button>
            </div>

            {/* Saved Presets List */}
            <div className="lg:col-span-7 flex flex-col gap-2.5">
              <span className="text-xs font-semibold tracking-wide text-slate-800 dark:text-amber-100">
                Saved Presets ({exportPresets.length})
              </span>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {exportPresets.map((preset) => {
                  const categoryLabel =
                    preset.deviceCategory === "windows"
                      ? "Windows"
                      : preset.deviceCategory === "android"
                        ? "Android"
                        : "Custom";
                  const fmtLabel =
                    preset.format === "jpeg" ? "JPG" : preset.format.toUpperCase();
                  const qualityText =
                    preset.format === "png"
                      ? "Lossless"
                      : `${Math.round(preset.quality * 100)}% quality`;

                  return (
                    <div
                      key={preset.id}
                      className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3.5 transition-colors ${
                        preset.isActiveForCategory
                          ? "border-blue-800 dark:border-amber-400 bg-blue-50/70 dark:bg-[#142454]"
                          : "border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#09122e]"
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-xs font-bold text-slate-900 dark:text-amber-50 truncate">
                            {preset.name}
                          </h3>
                          {exportPresets.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeletePreset(preset)}
                              aria-label={`Delete preset ${preset.name}`}
                              className="text-slate-400 hover:text-rose-500 transition-colors cursor-pointer shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-600 dark:text-blue-200/75">
                          <span>{categoryLabel}</span>
                          <span aria-hidden="true" className="mx-1.5">
                            ·
                          </span>
                          <span className="font-mono-spec font-semibold">{fmtLabel}</span>
                          <span aria-hidden="true" className="mx-1.5">
                            ·
                          </span>
                          <span>{qualityText}</span>
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        {preset.isActiveForCategory ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-900 dark:text-amber-300">
                            <Check className="h-3.5 w-3.5" />
                            <span>Active for {categoryLabel}</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleActivatePreset(preset)}
                            className="text-[11px] font-semibold text-blue-800 dark:text-amber-300 hover:underline cursor-pointer"
                          >
                            Set active for {categoryLabel}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Batch Selection, Rename & Tag Workbench */}
      {selectMode && (
        <div className="mt-5 rounded-2xl border border-slate-200 dark:border-blue-300/20 bg-white/95 dark:bg-[#0c1738]/95 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 dark:border-blue-300/12 pb-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono-spec text-xs font-semibold text-slate-900 dark:text-amber-200">
                {selectedIds.length} selected
              </span>
              <button
                type="button"
                onClick={handleSelectAllVisible}
                className="text-xs font-semibold text-blue-800 dark:text-amber-300 hover:underline cursor-pointer"
              >
                Select all visible ({filtered.length})
              </button>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="text-xs font-medium text-slate-500 dark:text-blue-200/70 hover:underline cursor-pointer"
                >
                  Clear selection
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Bulk Action Type Switcher: Rename vs Tag */}
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-blue-300/15 bg-slate-100 dark:bg-[#081028] p-0.5">
                <button
                  type="button"
                  onClick={() => setBulkActionTab("rename")}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    bulkActionTab === "rename"
                      ? "bg-white dark:bg-[#172a61] text-blue-950 dark:text-amber-300 shadow-sm"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Pencil className="h-3 w-3" />
                  <span>Rename</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBulkActionTab("tag")}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    bulkActionTab === "tag"
                      ? "bg-white dark:bg-[#172a61] text-blue-950 dark:text-amber-300 shadow-sm"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Tag className="h-3 w-3" />
                  <span>Tag</span>
                </button>
              </div>

              {bulkActionTab === "rename" ? (
                <div className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-blue-300/15 bg-slate-100 dark:bg-[#081028] p-0.5">
                  {(
                    [
                      { id: "series", label: "Numbered Series" },
                      { id: "affix", label: "Prefix / Suffix" },
                      { id: "individual", label: "Custom Each" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setRenameMode(m.id)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        renameMode === m.id
                          ? "bg-white dark:bg-[#172a61] text-blue-950 dark:text-amber-300 shadow-sm"
                          : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-blue-300/15 bg-slate-100 dark:bg-[#081028] p-0.5">
                  {(
                    [
                      { id: "add", label: "Add Tags" },
                      { id: "remove", label: "Remove Tags" },
                      { id: "replace", label: "Replace Tags" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setTagOpMode(m.id)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        tagOpMode === m.id
                          ? "bg-white dark:bg-[#172a61] text-blue-950 dark:text-amber-300 shadow-sm"
                          : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {selectedItems.length === 0 ? (
            <p className="pt-4 text-xs text-slate-500 dark:text-blue-200/70">
              Click any wallpaper cards below to select them for batch{" "}
              {bulkActionTab === "rename" ? "renaming" : "tagging"}.
            </p>
          ) : bulkActionTab === "tag" ? (
            <div className="mt-4 flex flex-col gap-4">
              <div className="max-w-xl">
                <label
                  htmlFor="batch-tag-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-amber-100 mb-1.5"
                >
                  {tagOpMode === "add"
                    ? "Labels to add (comma or space separated)"
                    : tagOpMode === "remove"
                      ? "Labels to remove from selected wallpapers"
                      : "Replace all labels on selected wallpapers with"}
                </label>
                <input
                  id="batch-tag-input"
                  type="text"
                  maxLength={140}
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  placeholder="e.g., nocturne, gold-sky, desktop-hero"
                  className="w-full rounded-xl border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#081028] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-700 dark:focus:border-amber-400 focus:outline-none"
                />
              </div>

              {/* Quick-select existing or suggested tags */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500 dark:text-blue-200/70 mr-1">
                  {tagOpMode === "remove" ? "Present on selected:" : "Quick labels:"}
                </span>
                {(tagOpMode === "remove"
                  ? selectedExistingTags
                  : Array.from(
                      new Set([
                        ...allLibraryTags.map((t) => t.tag),
                        ...SUGGESTED_STARTER_TAGS,
                      ])
                    )
                ).map((tag) => {
                  const chosen = parsedInputTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleAppendTagToken(tag)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        chosen
                          ? "border-blue-800 dark:border-amber-400 bg-blue-50 dark:bg-[#172a61] text-blue-950 dark:text-amber-200"
                          : "border-slate-200 dark:border-blue-300/15 bg-slate-50 dark:bg-[#09122e] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-blue-300/35"
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
                {tagOpMode === "remove" && selectedExistingTags.length === 0 && (
                  <span className="text-[11px] text-slate-400 dark:text-blue-200/55">
                    Selected wallpapers have no labels yet.
                  </span>
                )}
              </div>

              {/* Live Tag Preview + Apply Button */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200/70 dark:border-blue-300/12 pt-3.5">
                <div className="text-xs text-slate-600 dark:text-blue-200/80 space-y-1 max-w-2xl">
                  {tagPreview.slice(0, 3).map((entry) => (
                    <p key={entry.id} className="truncate">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {entry.title}
                      </span>
                      <span aria-hidden="true" className="mx-1.5">
                        →
                      </span>
                      <span className="font-semibold text-blue-900 dark:text-amber-200">
                        {entry.newTags.length > 0
                          ? entry.newTags.map((t) => `#${t}`).join(" ")
                          : "(no labels)"}
                      </span>
                    </p>
                  ))}
                  {tagPreview.length > 3 && (
                    <p className="text-[11px] text-slate-400 dark:text-blue-200/60">
                      +{tagPreview.length - 3} more selected
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={
                      selectedItems.length === 0 ||
                      batchAutoTagProgress !== null ||
                      isTagging
                    }
                    onClick={() => void runAutoTagForItems(selectedItems)}
                    className="inline-flex items-center gap-2 rounded-xl border border-blue-800/35 dark:border-amber-400/40 bg-blue-50 dark:bg-[#172a61] px-4 py-2.5 text-xs font-bold text-blue-950 dark:text-amber-200 hover:bg-blue-100 dark:hover:bg-[#1d3478] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Wand2 className="h-4 w-4" />
                    <span>
                      {batchAutoTagProgress
                        ? `Auto-Tagging ${batchAutoTagProgress.done}/${batchAutoTagProgress.total}...`
                        : `AI Auto-Tag (${selectedItems.length})`}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!canApplyTags || isTagging}
                    onClick={handleApplyBatchTag}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-900 dark:bg-amber-400 px-4 py-2.5 text-xs font-bold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Tag className="h-4 w-4" />
                    <span>
                      {isTagging
                        ? "Saving Labels..."
                        : `Apply Tags (${selectedItems.length})`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-col gap-4">
              {renameMode === "series" && (
                <div className="max-w-md">
                  <label
                    htmlFor="batch-series-base"
                    className="block text-xs font-semibold text-slate-700 dark:text-amber-100 mb-1.5"
                  >
                    Base Title (automatically numbered 01, 02…)
                  </label>
                  <input
                    id="batch-series-base"
                    type="text"
                    maxLength={72}
                    value={seriesBase}
                    onChange={(e) => setSeriesBase(e.target.value)}
                    placeholder="e.g., Arles Nocturne"
                    className="w-full rounded-xl border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#081028] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-700 dark:focus:border-amber-400 focus:outline-none"
                  />
                </div>
              )}

              {renameMode === "affix" && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 max-w-xl">
                  <div>
                    <label
                      htmlFor="batch-prefix"
                      className="block text-xs font-semibold text-slate-700 dark:text-amber-100 mb-1.5"
                    >
                      Prefix
                    </label>
                    <input
                      id="batch-prefix"
                      type="text"
                      maxLength={32}
                      value={prefixText}
                      onChange={(e) => setPrefixText(e.target.value)}
                      placeholder="e.g., 4K · "
                      className="w-full rounded-xl border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#081028] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-700 dark:focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="batch-suffix"
                      className="block text-xs font-semibold text-slate-700 dark:text-amber-100 mb-1.5"
                    >
                      Suffix
                    </label>
                    <input
                      id="batch-suffix"
                      type="text"
                      maxLength={32}
                      value={suffixText}
                      onChange={(e) => setSuffixText(e.target.value)}
                      placeholder="e.g., (Remastered)"
                      className="w-full rounded-xl border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#081028] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-700 dark:focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {renameMode === "individual" && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {selectedItems.map((item) => (
                    <div key={item.id} className="flex flex-col gap-1">
                      <label
                        htmlFor={`rename-${item.id}`}
                        className="text-[11px] text-slate-500 dark:text-blue-200/70 truncate"
                      >
                        Current: {item.title}
                      </label>
                      <input
                        id={`rename-${item.id}`}
                        type="text"
                        maxLength={80}
                        value={individualTitles[item.id] ?? item.title}
                        onChange={(e) =>
                          setIndividualTitles((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#081028] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-700 dark:focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Live preview + Apply button */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200/70 dark:border-blue-300/12 pt-3.5">
                <div className="text-xs text-slate-600 dark:text-blue-200/80 space-y-1 max-w-2xl">
                  {renamePreview.slice(0, 3).map((entry) => (
                    <p key={entry.id} className="truncate">
                      <span className="text-slate-400 dark:text-blue-200/50">{entry.oldTitle}</span>
                      <span aria-hidden="true" className="mx-1.5">
                        →
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-amber-200">
                        {entry.newTitle || "(empty)"}
                      </span>
                    </p>
                  ))}
                  {renamePreview.length > 3 && (
                    <p className="text-[11px] text-slate-400 dark:text-blue-200/60">
                      +{renamePreview.length - 3} more selected
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!canApplyRename || isRenaming}
                  onClick={handleApplyBatchRename}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-900 dark:bg-amber-400 px-4 py-2.5 text-xs font-bold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Check className="h-4 w-4" />
                  <span>
                    {isRenaming
                      ? "Saving Titles..."
                      : `Apply Rename (${selectedItems.length})`}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <MotionConfig reducedMotion="user">
        {/* Recently Deleted Workbench */}
        {recentlyDeletedOpen && (
          <section
            aria-label="Recently Deleted wallpapers"
            className="mt-5 rounded-2xl border border-slate-200 dark:border-blue-300/20 bg-white/95 dark:bg-[#0c1738]/95 p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 dark:border-blue-300/12 pb-3.5">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-amber-50">
                  Recently Deleted ({deletedItems.length})
                </h2>
                <p className="text-xs text-slate-600 dark:text-blue-200/75">
                  Removed wallpapers remain recoverable for {TRASH_RETENTION_DAYS} days before automatic permanent removal.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {deletedItems.length > 0 && (
                  <>
                    <button
                      type="button"
                      disabled={isEmptyingTrash || trashBusyId !== null}
                      onClick={() => void handleRestoreAllTrash()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-800/30 dark:border-amber-400/35 bg-blue-50/70 dark:bg-[#172a61] px-3 py-1.5 text-xs font-semibold text-blue-950 dark:text-amber-200 hover:bg-blue-100 dark:hover:bg-[#1c3373] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Restore All</span>
                    </button>

                    {confirmEmptyTrash ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isEmptyingTrash}
                          onClick={() => void handleConfirmEmptyTrash()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>
                            {isEmptyingTrash
                              ? "Emptying..."
                              : `Confirm Empty (${deletedItems.length})`}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={isEmptyingTrash}
                          onClick={() => setConfirmEmptyTrash(false)}
                          className="rounded-lg border border-slate-200 dark:border-blue-300/20 px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#13224f] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isEmptyingTrash || trashBusyId !== null}
                        onClick={() => setConfirmEmptyTrash(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 dark:border-rose-400/30 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/10 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Empty Trash</span>
                      </button>
                    )}
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setRecentlyDeletedOpen(false);
                    setConfirmEmptyTrash(false);
                  }}
                  aria-label="Close recently deleted panel"
                  className="rounded-lg border border-slate-200 dark:border-blue-300/20 p-1.5 text-slate-500 hover:text-slate-900 dark:text-blue-200/75 dark:hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {deletedItems.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 dark:border-blue-300/15 bg-slate-50/75 dark:bg-[#081028] px-6 py-8 text-center">
                <p className="text-sm font-semibold text-slate-800 dark:text-amber-100">
                  Recently Deleted is empty
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-blue-200/70">
                  When you delete a wallpaper from your gallery, it stays recoverable here for {TRASH_RETENTION_DAYS} days.
                </p>
              </div>
            ) : (
              <motion.div
                layout
                className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
              >
                <AnimatePresence mode="popLayout">
                  {deletedItems.map((item) => {
                    const daysLeft = getRemainingTrashDays(item.deletedAt);
                    const isUrgent = daysLeft <= 3;
                    const busy = trashBusyId === item.id || isEmptyingTrash;
                    const deletedLabel = item.deletedAt
                      ? new Date(item.deletedAt).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                        })
                      : "Recently";

                    return (
                      <motion.article
                        key={item.id}
                        layout="position"
                        initial={{ opacity: 0, scale: 0.96, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.94, y: -8 }}
                        transition={{
                          layout: { type: "spring", stiffness: 380, damping: 32 },
                          opacity: { duration: 0.16 },
                          scale: { duration: 0.18 },
                        }}
                        className="flex flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-blue-300/15 bg-slate-50/70 dark:bg-[#081028] transition-colors duration-150"
                      >
                        <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900">
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover opacity-85"
                          />
                        </div>

                        <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                          <div>
                            <h3 className="font-display text-base font-bold text-slate-900 dark:text-amber-50 truncate">
                              {item.title}
                            </h3>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 dark:text-blue-200/70">
                              <span>{item.stylePreset}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-spec">
                                {item.targetWidth}×{item.targetHeight}
                              </span>
                            </p>
                            <p
                              className={`mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                                isUrgent
                                  ? "text-rose-600 dark:text-rose-300"
                                  : "text-amber-700 dark:text-amber-300"
                              }`}
                            >
                              <Clock className="h-3 w-3 shrink-0" />
                              <span>
                                {daysLeft === 0
                                  ? "Expires today"
                                  : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`}
                              </span>
                              <span
                                aria-hidden="true"
                                className="text-slate-400 dark:text-blue-300/35"
                              >
                                ·
                              </span>
                              <span className="font-normal text-slate-500 dark:text-blue-200/65">
                                Deleted {deletedLabel}
                              </span>
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 dark:border-blue-300/10 pt-2.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRestoreSingle(item)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 dark:bg-amber-400 px-3 py-1.5 text-xs font-bold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Restore</span>
                            </button>

                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handlePermanentDeleteSingle(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-blue-300/20 px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-rose-300 hover:text-rose-600 dark:hover:border-rose-400/40 dark:hover:text-rose-300 disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete Forever</span>
                            </button>
                          </div>
                        </div>
                      </motion.article>
                    );
                  })}
                </AnimatePresence>
              </motion.div>
            )}
          </section>
        )}

        {filtered.length === 0 ? (
          <motion.div
            key="empty-gallery-state"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="mt-10 rounded-2xl border border-slate-200 dark:border-blue-300/15 bg-white/70 dark:bg-[#0c1738]/70 p-12 text-center"
          >
            {searchQuery.trim() || activeTagFilter || activePairGroupId || filter !== "all" ? (
              <>
                <p className="font-display text-lg font-semibold text-slate-800 dark:text-amber-100">
                  No matching wallpapers found
                </p>
                <p className="mt-1 text-sm text-slate-500 dark:text-blue-200/70">
                  {searchQuery.trim()
                    ? `No titles or tags match "${searchQuery.trim()}".`
                    : "Try switching filters or clearing the selected tag or set."}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setActiveTagFilter(null);
                    setActivePairGroupId(null);
                    setFilter("all");
                  }}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-blue-300/25 bg-white dark:bg-[#13224f] px-4 py-2 text-xs font-semibold text-slate-800 dark:text-amber-200 hover:border-amber-400/60 transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Clear search &amp; filters</span>
                </button>
              </>
            ) : (
              <>
                <p className="font-display text-lg font-semibold text-slate-800 dark:text-amber-100">
                  No wallpapers in this view yet
                </p>
                <p className="mt-1 text-sm text-slate-500 dark:text-blue-200/70">
                  Star your favorite skies or paint a new scene in the Studio.
                </p>
              </>
            )}
          </motion.div>
        ) : layoutMode === "masonry" ? (
          <div className="mt-6 columns-2 gap-3.5 sm:columns-3 lg:columns-4 xl:columns-5">
            {filtered.map((item) => {
              const isSelected = item.id === activeId;
              const isChecked = selectedIds.includes(item.id);
              const pairSiblings = item.pairGroupId
                ? (pairGroupsMap.get(item.pairGroupId) ?? [])
                : [];
              const hasPair = pairSiblings.length >= 2;
              const isLandscape = item.targetWidth >= item.targetHeight;
              const activeExportPreset = getActivePresetForCategory(item.deviceCategory);
              const exportFmtLabel =
                activeExportPreset.format === "jpeg"
                  ? "JPG"
                  : activeExportPreset.format.toUpperCase();
              const rawRatio =
                item.targetWidth > 0 && item.targetHeight > 0
                  ? item.targetWidth / item.targetHeight
                  : 1.6;
              const clampedRatio = Math.min(1.85, Math.max(0.56, rawRatio));

              return (
                <motion.article
                  key={item.id}
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.16 }}
                  className={`group relative mb-3.5 break-inside-avoid flex flex-col rounded-xl border bg-white dark:bg-[#0c1738] transition-colors duration-150 ${
                    selectMode && isChecked
                      ? "border-amber-500 dark:border-amber-400 ring-2 ring-amber-400/35 shadow-md"
                      : isSelected
                        ? "border-blue-800 dark:border-amber-400 shadow-md"
                        : "border-slate-200 dark:border-blue-300/15 hover:border-slate-300 dark:hover:border-blue-300/35"
                  }`}
                >
                  <div
                    style={{ aspectRatio: String(clampedRatio) }}
                    className="relative w-full overflow-hidden rounded-t-xl bg-gradient-to-br from-[#0e1f4d] to-[#060d24]"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        selectMode ? toggleItemSelected(item) : onSelectInStudio(item)
                      }
                      aria-label={
                        selectMode
                          ? `${isChecked ? "Deselect" : "Select"} ${item.title}`
                          : `Open ${item.title} in Studio`
                      }
                      className="h-full w-full block cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-400"
                    >
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 via-black/30 to-transparent"
                      />
                    </button>

                    {selectMode ? (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute top-2 left-2 inline-flex h-6 w-6 items-center justify-center rounded-md backdrop-blur-sm transition-colors ${
                          isChecked
                            ? "bg-amber-400 text-[#071029]"
                            : "bg-slate-950/65 text-white/85"
                        }`}
                      >
                        {isChecked ? (
                          <CheckSquare className="h-3.5 w-3.5" />
                        ) : (
                          <Square className="h-3.5 w-3.5" />
                        )}
                      </span>
                    ) : (
                      <div className="absolute top-2 right-2 z-10 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity duration-150">
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(item.id)}
                          aria-label={
                            item.favorite ? "Remove from favorites" : "Add to favorites"
                          }
                          title={item.favorite ? "Unfavorite" : "Favorite"}
                          className={`rounded-md p-1.5 backdrop-blur-sm transition-colors cursor-pointer ${
                            item.favorite
                              ? "bg-slate-950/75 text-amber-400"
                              : "bg-slate-950/70 text-white/90 hover:text-amber-300"
                          }`}
                        >
                          <Heart
                            className={`h-3.5 w-3.5 ${item.favorite ? "fill-current" : ""}`}
                          />
                        </button>
                        <button
                          type="button"
                          disabled={downloadingId === item.id}
                          onClick={() => void handleQuickDownload(item)}
                          aria-label={`Quick export ${item.title} (${exportFmtLabel})`}
                          title={`Quick export ${item.targetWidth}×${item.targetHeight} ${exportFmtLabel}`}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold backdrop-blur-sm transition-colors cursor-pointer disabled:opacity-60 ${
                            exportedId === item.id
                              ? "bg-emerald-600 text-white"
                              : "bg-slate-950/75 text-white hover:bg-blue-900 dark:hover:bg-amber-400 dark:hover:text-[#071029]"
                          }`}
                        >
                          {exportedId === item.id ? (
                            <Check className="h-3 w-3 shrink-0" />
                          ) : (
                            <Download className="h-3 w-3 shrink-0" />
                          )}
                          <span>
                            {downloadingId === item.id
                              ? "..."
                              : exportedId === item.id
                                ? "Done"
                                : exportFmtLabel}
                          </span>
                        </button>
                      </div>
                    )}

                    <div className="pointer-events-none absolute inset-x-0 bottom-0 px-2.5 pb-2 pt-4">
                      <h3 className="font-display text-sm font-bold leading-tight text-white truncate drop-shadow">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-white/80 truncate">
                        <span className="truncate">{item.stylePreset}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-spec tabular-nums shrink-0">
                          {item.targetWidth}×{item.targetHeight}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1.5 px-2.5 py-2">
                    <div className="min-w-0 flex items-center gap-1.5 overflow-hidden">
                      {hasPair && (
                        <button
                          type="button"
                          onClick={() =>
                            setActivePairGroupId(
                              activePairGroupId === item.pairGroupId
                                ? null
                                : (item.pairGroupId ?? null)
                            )
                          }
                          title="Filter Gallery to this linked wallpaper set"
                          className={`inline-flex items-center gap-0.5 text-[10px] font-bold shrink-0 cursor-pointer hover:underline ${
                            activePairGroupId === item.pairGroupId
                              ? "text-amber-600 dark:text-amber-300"
                              : "text-blue-900 dark:text-amber-300"
                          }`}
                        >
                          <Link2 className="h-3 w-3 shrink-0" />
                          <span>{pairSiblings.length}</span>
                        </button>
                      )}
                      {item.tags && item.tags.length > 0 ? (
                        item.tags.slice(0, 2).map((tag) => {
                          const isFilterActive = activeTagFilter === tag;
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() =>
                                setActiveTagFilter(isFilterActive ? null : tag)
                              }
                              title={`Filter gallery by #${tag}`}
                              className={`text-[10px] font-semibold truncate transition-colors cursor-pointer ${
                                isFilterActive
                                  ? "text-amber-600 dark:text-amber-300 underline"
                                  : "text-blue-800/85 dark:text-amber-300/85 hover:underline"
                              }`}
                            >
                              #{tag}
                            </button>
                          );
                        })
                      ) : (
                        <button
                          type="button"
                          disabled={autoTaggingIds.includes(item.id)}
                          onClick={() => void runAutoTagForItems([item])}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-800 dark:text-amber-300 hover:underline disabled:opacity-60 whitespace-nowrap cursor-pointer"
                        >
                          <Wand2
                            className={`h-3 w-3 shrink-0 ${
                              autoTaggingIds.includes(item.id) ? "animate-pulse" : ""
                            }`}
                          />
                          <span>
                            {autoTaggingIds.includes(item.id) ? "Tagging..." : "Auto-Tag"}
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="relative flex items-center gap-0.5 shrink-0" data-quick-export-menu>
                      {onAdaptCompanion && (
                        <button
                          type="button"
                          disabled={isAdapting || Boolean(adaptingPairId)}
                          onClick={() =>
                            void handleGalleryAdaptCompanion(
                              item,
                              isLandscape ? "android-fhd" : "win-qhd"
                            )
                          }
                          aria-label={
                            isLandscape
                              ? `AI adapt ${item.title} for Phone`
                              : `AI adapt ${item.title} for Desktop`
                          }
                          title={
                            isLandscape
                              ? "AI Recompose matched Phone (1080×2400)"
                              : "AI Recompose matched Desktop (2560×1440)"
                          }
                          className="rounded-md p-1 text-slate-500 dark:text-blue-200/75 hover:text-blue-900 dark:hover:text-amber-300 cursor-pointer disabled:opacity-50"
                        >
                          {isLandscape ? (
                            <Smartphone
                              className={`h-3.5 w-3.5 ${
                                adaptingPairId === item.id ? "animate-pulse text-amber-400" : ""
                              }`}
                            />
                          ) : (
                            <Monitor
                              className={`h-3.5 w-3.5 ${
                                adaptingPairId === item.id ? "animate-pulse text-amber-400" : ""
                              }`}
                            />
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={downloadingId === item.id}
                        onClick={() =>
                          setExportMenuItemId((curr) =>
                            curr === item.id ? null : item.id
                          )
                        }
                        aria-expanded={exportMenuItemId === item.id}
                        aria-label={`Choose download format for ${item.title}`}
                        title="Choose PNG, JPEG, or WebP export"
                        className="rounded-md p-1 text-slate-500 dark:text-blue-200/75 hover:text-slate-900 dark:hover:text-white cursor-pointer disabled:opacity-55"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onShare(item)}
                        aria-label={`Share ${item.title}`}
                        title="Share to social"
                        className="rounded-md p-1 text-slate-500 dark:text-blue-200/75 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                      </button>

                      {!item.isCurated && (
                        <button
                          type="button"
                          onClick={() => onDelete(item.id)}
                          aria-label={`Delete ${item.title}`}
                          title="Delete"
                          className="rounded-md p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}

                      {exportMenuItemId === item.id && (
                        <div
                          role="menu"
                          aria-label={`Quick export formats for ${item.title}`}
                          className="absolute bottom-full right-0 z-30 mb-1.5 w-56 rounded-xl border border-slate-200 dark:border-blue-300/20 bg-white dark:bg-[#0c1738] p-1.5 shadow-xl"
                        >
                          <p className="px-2 py-1 text-[10px] font-semibold text-slate-500 dark:text-blue-200/70">
                            Export {item.targetWidth}×{item.targetHeight}:
                          </p>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => void handleQuickDownload(item, "png", 1)}
                            className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-[#172a61] cursor-pointer"
                          >
                            <span>PNG (Lossless)</span>
                            {activeExportPreset.format === "png" && (
                              <span className="text-[10px] text-blue-700 dark:text-amber-300">
                                Preset
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() =>
                              void handleQuickDownload(item, "jpeg", jpegQuickQuality)
                            }
                            className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-[#172a61] cursor-pointer"
                          >
                            <span>JPEG ({Math.round(jpegQuickQuality * 100)}%)</span>
                            {activeExportPreset.format === "jpeg" && (
                              <span className="text-[10px] text-blue-700 dark:text-amber-300">
                                Preset
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => void handleQuickDownload(item, "webp", 0.9)}
                            className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-[#172a61] cursor-pointer"
                          >
                            <span>WebP (90%)</span>
                            {activeExportPreset.format === "webp" && (
                              <span className="text-[10px] text-blue-700 dark:text-amber-300">
                                Preset
                              </span>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        ) : (
          <motion.div
            layout
            className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
          >
            <AnimatePresence mode="popLayout">
              {filtered.map((item) => {
                const isSelected = item.id === activeId;
                const isChecked = selectedIds.includes(item.id);
                const pairSiblings = item.pairGroupId
                  ? (pairGroupsMap.get(item.pairGroupId) ?? [])
                  : [];
                const hasPair = pairSiblings.length >= 2;
                const isLandscape = item.targetWidth >= item.targetHeight;
                const hasOppositeSibling = pairSiblings.some((s) =>
                  isLandscape ? s.targetHeight > s.targetWidth : s.targetWidth >= s.targetHeight
                );
                const activeExportPreset = getActivePresetForCategory(item.deviceCategory);
                const exportFmtLabel =
                  activeExportPreset.format === "jpeg"
                    ? "JPG"
                    : activeExportPreset.format.toUpperCase();
                return (
                  <motion.article
                    key={item.id}
                    layout="position"
                    initial={{ opacity: 0, scale: 0.96, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94, y: -8 }}
                    transition={{
                      layout: { type: "spring", stiffness: 380, damping: 32 },
                      opacity: { duration: 0.18 },
                      scale: { duration: 0.2 },
                      y: { duration: 0.2 },
                    }}
                    className={`group flex flex-col overflow-hidden rounded-2xl border transition-colors duration-150 bg-white dark:bg-[#0c1738] ${
                      selectMode && isChecked
                        ? "border-amber-500 dark:border-amber-400 ring-2 ring-amber-400/35 shadow-md"
                        : isSelected
                        ? "border-blue-800 dark:border-amber-400 shadow-md"
                        : "border-slate-200 dark:border-blue-300/15 hover:border-slate-300 dark:hover:border-blue-300/35"
                    }`}
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-[#0e1f4d] to-[#060d24]">
                      <button
                        type="button"
                        onClick={() =>
                          selectMode ? toggleItemSelected(item) : onSelectInStudio(item)
                        }
                        className="h-full w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                      >
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />

                        {selectMode && (
                          <span
                            aria-hidden="true"
                            className={`absolute top-3 left-3 inline-flex h-7 w-7 items-center justify-center rounded-lg backdrop-blur-sm transition-colors ${
                              isChecked
                                ? "bg-amber-400 text-[#071029]"
                                : "bg-slate-950/65 text-white/85"
                            }`}
                          >
                            {isChecked ? (
                              <CheckSquare className="h-4 w-4" />
                            ) : (
                              <Square className="h-4 w-4" />
                            )}
                          </span>
                        )}
                      </button>

                      {!selectMode && (
                        <button
                          type="button"
                          disabled={downloadingId === item.id}
                          onClick={() => void handleQuickDownload(item)}
                          aria-label={`Quick export ${item.title} (${exportFmtLabel})`}
                          title={`Quick export ${item.targetWidth}×${item.targetHeight} ${exportFmtLabel} without opening Studio`}
                          className={`absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold backdrop-blur-sm transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                            exportedId === item.id
                              ? "bg-emerald-600 text-white"
                              : "bg-slate-950/75 text-white hover:bg-blue-900 dark:hover:bg-amber-400 dark:hover:text-[#071029]"
                          }`}
                        >
                          {exportedId === item.id ? (
                            <Check className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <Download className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span>
                            {downloadingId === item.id
                              ? "Exporting..."
                              : exportedId === item.id
                                ? "Exported"
                                : `Export ${exportFmtLabel}`}
                          </span>
                        </button>
                      )}
                    </div>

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
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-spec">
                            {exportFmtLabel}
                            {activeExportPreset.format !== "png"
                              ? ` ${Math.round(activeExportPreset.quality * 100)}%`
                              : ""}
                          </span>
                          {item.cloudUrl && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-blue-800 dark:text-amber-300 font-semibold">
                                Cloud Synced
                              </span>
                            </>
                          )}
                          {hasPair && (
                            <>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setActivePairGroupId(
                                    activePairGroupId === item.pairGroupId
                                      ? null
                                      : (item.pairGroupId ?? null)
                                  )
                                }
                                className="inline-flex items-center gap-1 font-semibold text-blue-800 dark:text-amber-300 hover:underline cursor-pointer"
                              >
                                <Link2 className="h-3 w-3 shrink-0" />
                                <span>Set ({pairSiblings.length})</span>
                              </button>
                            </>
                          )}
                        </p>
                        {item.tags && item.tags.length > 0 ? (
                          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            {item.tags.map((tag) => {
                              const isFilterActive = activeTagFilter === tag;
                              return (
                                <button
                                  key={tag}
                                  type="button"
                                  onClick={() =>
                                    setActiveTagFilter(isFilterActive ? null : tag)
                                  }
                                  title={`Filter gallery by #${tag}`}
                                  className={`text-[11px] font-semibold transition-colors cursor-pointer ${
                                    isFilterActive
                                      ? "text-amber-600 dark:text-amber-300 underline"
                                      : "text-blue-800/85 dark:text-amber-300/85 hover:underline"
                                  }`}
                                >
                                  #{tag}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="mt-2 flex items-center gap-2">
                            <button
                              type="button"
                              disabled={autoTaggingIds.includes(item.id)}
                              onClick={() => void runAutoTagForItems([item])}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-800 dark:text-amber-300 hover:underline disabled:opacity-60 cursor-pointer"
                            >
                              <Wand2
                                className={`h-3 w-3 ${
                                  autoTaggingIds.includes(item.id) ? "animate-pulse" : ""
                                }`}
                              />
                              <span>
                                {autoTaggingIds.includes(item.id)
                                  ? "Analyzing prompt & artwork..."
                                  : "AI Auto-Tag"}
                              </span>
                            </button>
                          </div>
                        )}

                        {hasPair ? (
                          <div className="mt-2.5 rounded-xl border border-slate-200/85 dark:border-blue-300/15 bg-slate-50/80 dark:bg-[#081028] p-2">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-amber-200">
                                <Link2 className="h-3 w-3 text-blue-700 dark:text-amber-400" />
                                <span>Linked Set ({pairSiblings.length})</span>
                              </span>
                              <div className="flex items-center gap-2">
                                {onAdaptCompanion && !hasOppositeSibling && (
                                  <button
                                    type="button"
                                    disabled={isAdapting || Boolean(adaptingPairId)}
                                    onClick={() =>
                                      void handleGalleryAdaptCompanion(
                                        item,
                                        isLandscape ? "android-fhd" : "win-qhd"
                                      )
                                    }
                                    className="font-semibold text-blue-800 dark:text-amber-300 hover:underline disabled:opacity-50 cursor-pointer whitespace-nowrap"
                                  >
                                    {adaptingPairId === item.id
                                      ? "Adapting..."
                                      : isLandscape
                                        ? "+ Phone"
                                        : "+ Desktop"}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActivePairGroupId(
                                      activePairGroupId === item.pairGroupId
                                        ? null
                                        : (item.pairGroupId ?? null)
                                    )
                                  }
                                  className="font-semibold text-slate-600 dark:text-blue-200/80 hover:underline cursor-pointer whitespace-nowrap"
                                >
                                  {activePairGroupId === item.pairGroupId
                                    ? "Show All"
                                    : "View Set"}
                                </button>
                              </div>
                            </div>
                            <div className="mt-1.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                              {pairSiblings.map((sibling) => {
                                const isCurrent = sibling.id === item.id;
                                const sibPortrait =
                                  sibling.targetHeight > sibling.targetWidth;
                                return (
                                  <button
                                    key={sibling.id}
                                    type="button"
                                    onClick={() => onSelectInStudio(sibling)}
                                    title={`Open ${sibling.title} (${sibling.targetWidth}×${sibling.targetHeight}) in Studio`}
                                    className={`inline-flex items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left transition-colors shrink-0 cursor-pointer ${
                                      isCurrent
                                        ? "border-blue-800 dark:border-amber-400 bg-blue-50/70 dark:bg-[#172a61]"
                                        : "border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] hover:border-amber-400/60"
                                    }`}
                                  >
                                    <img
                                      src={sibling.imageUrl}
                                      alt={sibling.title}
                                      loading="lazy"
                                      referrerPolicy="no-referrer"
                                      className={`rounded-sm object-cover shrink-0 ${
                                        sibPortrait ? "h-5 w-3.5" : "h-4 w-6"
                                      }`}
                                    />
                                    <span className="font-mono-spec text-[10px] font-medium text-slate-700 dark:text-blue-100/90 whitespace-nowrap">
                                      {sibPortrait ? "Phone" : "Desktop"} ·{" "}
                                      {sibling.targetWidth}×{sibling.targetHeight}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          onAdaptCompanion && (
                            <div className="mt-2">
                              <button
                                type="button"
                                disabled={isAdapting || Boolean(adaptingPairId)}
                                onClick={() =>
                                  void handleGalleryAdaptCompanion(
                                    item,
                                    isLandscape ? "android-fhd" : "win-qhd"
                                  )
                                }
                                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-800 dark:text-amber-300 hover:underline disabled:opacity-50 cursor-pointer"
                              >
                                {isLandscape ? (
                                  <Smartphone className="h-3 w-3 shrink-0" />
                                ) : (
                                  <Monitor className="h-3 w-3 shrink-0" />
                                )}
                                <span>
                                  {adaptingPairId === item.id
                                    ? "AI recomposing matched companion..."
                                    : isLandscape
                                      ? "AI Adapt matched Phone (1080×2400)"
                                      : "AI Adapt matched Desktop (2560×1440)"}
                                </span>
                              </button>
                            </div>
                          )
                        )}
                      </div>

                      {/* Cloud Sync & Permanent Public URL Box */}
                      {item.cloudUrl ? (
                        <div className="rounded-xl border border-blue-700/20 dark:border-amber-400/25 bg-blue-50/55 dark:bg-[#081028] p-2.5 flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-950 dark:text-amber-200">
                              <Cloud className="h-3 w-3 text-amber-500 dark:text-amber-400" />
                              <span>Permanent Public Link</span>
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleCopyCloudLink(item)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-blue-300/20 bg-white dark:bg-[#13224f] px-2 py-1 text-[11px] font-semibold text-slate-800 dark:text-slate-100 hover:border-amber-500/60 transition-colors cursor-pointer whitespace-nowrap"
                              >
                                {copiedLinkId === item.id ? (
                                  <Check className="h-3 w-3 text-amber-500" />
                                ) : (
                                  <Copy className="h-3 w-3 text-blue-700 dark:text-amber-400" />
                                )}
                                <span>{copiedLinkId === item.id ? "Copied" : "Copy URL"}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenPublicLink(item)}
                                title="Open permanent public wallpaper page"
                                aria-label={`Open public page for ${item.title}`}
                                className="rounded-md border border-slate-200 dark:border-blue-300/20 bg-white dark:bg-[#13224f] p-1 text-slate-700 dark:text-slate-200 hover:border-amber-500/60 transition-colors cursor-pointer"
                              >
                                <ExternalLink className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void onUnsyncCloud(item)}
                                disabled={syncingIds.includes(item.id)}
                                title="Remove permanent public link from cloud"
                                aria-label={`Remove cloud link for ${item.title}`}
                                className="rounded-md border border-slate-200 dark:border-blue-300/20 bg-white dark:bg-[#13224f] p-1 text-slate-500 hover:text-rose-500 transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <CloudOff className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                          <input
                            type="text"
                            readOnly
                            aria-label={`Permanent URL for ${item.title}`}
                            value={item.cloudUrl}
                            onFocus={(e) => e.currentTarget.select()}
                            className="w-full rounded-md border border-slate-200/80 dark:border-blue-300/15 bg-white/90 dark:bg-[#0c1738] px-2 py-1 font-mono-spec text-[10px] text-slate-700 dark:text-blue-100/85 focus:outline-none"
                          />
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={syncingIds.includes(item.id)}
                          onClick={() => void handleCardCloudSync(item)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#09122e] px-3 py-2 text-xs font-semibold text-blue-900 dark:text-amber-200 hover:border-blue-700/40 dark:hover:border-amber-400/50 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <CloudUpload className="h-3.5 w-3.5" />
                          <span>
                            {syncingIds.includes(item.id)
                              ? "Syncing to Cloud..."
                              : "Cloud Sync & Get Public URL"}
                          </span>
                        </button>
                      )}

                      {/* Direct Quick-Export Bar (downloads directly from grid without activating in Studio) */}
                      <div
                        className="relative flex items-stretch gap-1"
                        data-quick-export-menu
                      >
                        <button
                          type="button"
                          disabled={downloadingId === item.id}
                          onClick={() => void handleQuickDownload(item)}
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-l-xl px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-55 ${
                            exportedId === item.id
                              ? "bg-emerald-600 text-white"
                              : "bg-blue-900 dark:bg-amber-400 text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300"
                          }`}
                        >
                          {exportedId === item.id ? (
                            <Check className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <Download className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span>
                            {downloadingId === item.id
                              ? "Exporting..."
                              : exportedId === item.id
                                ? "Downloaded!"
                                : `Quick Export · ${exportFmtLabel}`}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={downloadingId === item.id}
                          onClick={() =>
                            setExportMenuItemId((curr) =>
                              curr === item.id ? null : item.id
                            )
                          }
                          aria-expanded={exportMenuItemId === item.id}
                          aria-label={`Choose download format for ${item.title}`}
                          title="Choose between PNG and JPEG formats"
                          className="inline-flex items-center justify-center rounded-r-xl bg-blue-950 dark:bg-amber-500 px-2.5 text-white dark:text-[#071029] hover:bg-blue-900 dark:hover:bg-amber-400 transition-colors cursor-pointer disabled:opacity-55"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>

                        {exportMenuItemId === item.id && (
                          <div
                            role="menu"
                            aria-label={`Quick export formats for ${item.title}`}
                            className="absolute bottom-full right-0 z-20 mb-1.5 w-64 rounded-xl border border-slate-200 dark:border-blue-300/20 bg-white dark:bg-[#0c1738] p-2 shadow-xl"
                          >
                            <p className="px-2 py-1 text-[10px] font-semibold text-slate-500 dark:text-blue-200/70">
                              Export {item.targetWidth}×{item.targetHeight} format:
                            </p>

                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => void handleQuickDownload(item, "png", 1)}
                              className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-blue-50 dark:hover:bg-[#172a61] cursor-pointer"
                            >
                              <div className="min-w-0">
                                <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
                                  Download as PNG
                                </span>
                                <span className="block text-[10px] text-slate-500 dark:text-blue-200/70">
                                  Lossless quality · Larger file
                                </span>
                              </div>
                              {activeExportPreset.format === "png" && (
                                <span className="text-[10px] font-semibold text-blue-700 dark:text-amber-300 shrink-0">
                                  Preset
                                </span>
                              )}
                            </button>

                            <button
                              type="button"
                              role="menuitem"
                              onClick={() =>
                                void handleQuickDownload(item, "jpeg", jpegQuickQuality)
                              }
                              className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-blue-50 dark:hover:bg-[#172a61] cursor-pointer"
                            >
                              <div className="min-w-0">
                                <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
                                  Download as JPEG
                                </span>
                                <span className="block text-[10px] text-slate-500 dark:text-blue-200/70">
                                  Optimized smaller size ({Math.round(jpegQuickQuality * 100)}%)
                                </span>
                              </div>
                              {activeExportPreset.format === "jpeg" && (
                                <span className="text-[10px] font-semibold text-blue-700 dark:text-amber-300 shrink-0">
                                  Preset
                                </span>
                              )}
                            </button>

                            <div className="mx-2 my-1.5 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-blue-300/12 pt-1.5">
                              <span className="text-[10px] font-medium text-slate-500 dark:text-blue-200/70">
                                JPEG size optimization:
                              </span>
                              <div className="flex items-center gap-1 rounded-md border border-slate-200 dark:border-blue-300/15 bg-slate-50 dark:bg-[#081028] p-0.5">
                                {(
                                  [
                                    { q: 0.92, label: "92%" },
                                    { q: 0.85, label: "85%" },
                                    { q: 0.72, label: "72%" },
                                  ] as const
                                ).map((opt) => {
                                  const selectedQ =
                                    Math.abs(jpegQuickQuality - opt.q) < 0.01;
                                  return (
                                    <button
                                      key={opt.label}
                                      type="button"
                                      onClick={() => setJpegQuickQuality(opt.q)}
                                      className={`rounded px-1.5 py-0.5 font-mono-spec text-[10px] font-semibold transition-colors cursor-pointer ${
                                        selectedQ
                                          ? "bg-blue-900 dark:bg-amber-400 text-white dark:text-[#071029]"
                                          : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => void handleQuickDownload(item, "webp", 0.9)}
                              className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-blue-50 dark:hover:bg-[#172a61] cursor-pointer"
                            >
                              <div className="min-w-0">
                                <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
                                  Download as WebP
                                </span>
                                <span className="block text-[10px] text-slate-500 dark:text-blue-200/70">
                                  Modern compact (90%)
                                </span>
                              </div>
                              {activeExportPreset.format === "webp" && (
                                <span className="text-[10px] font-semibold text-blue-700 dark:text-amber-300 shrink-0">
                                  Preset
                                </span>
                              )}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-slate-100 dark:border-blue-300/10 pt-3">
                        {selectMode ? (
                          <button
                            type="button"
                            onClick={() => toggleItemSelected(item)}
                            className="text-xs font-semibold text-blue-900 dark:text-amber-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {isChecked ? "Deselect" : "Select"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectInStudio(item)}
                            className="text-xs font-semibold text-blue-900 dark:text-amber-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Open in Studio
                          </button>
                        )}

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
                            onClick={() => void handleQuickDownload(item)}
                            disabled={downloadingId === item.id}
                            aria-label={`Download ${exportFmtLabel} via ${activeExportPreset.name}`}
                            title={`Download ${exportFmtLabel} (${
                              activeExportPreset.format === "png"
                                ? "Lossless"
                                : `${Math.round(activeExportPreset.quality * 100)}%`
                            }) · Preset: ${activeExportPreset.name}`}
                            className="rounded-lg p-1.5 text-slate-500 dark:text-blue-200/75 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            {exportedId === item.id ? (
                              <Check className="h-4 w-4 text-emerald-500" />
                            ) : (
                              <Download className="h-4 w-4" />
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={autoTaggingIds.includes(item.id)}
                            onClick={() => void runAutoTagForItems([item])}
                            aria-label={`Auto-tag ${item.title} with AI`}
                            title={
                              autoTaggingIds.includes(item.id)
                                ? "Analyzing prompt & image..."
                                : "AI Auto-Tag from prompt & artwork"
                            }
                            className={`rounded-lg p-1.5 transition-colors cursor-pointer disabled:opacity-55 ${
                              autoTaggingIds.includes(item.id)
                                ? "text-amber-500 dark:text-amber-300 animate-pulse"
                                : "text-slate-500 dark:text-blue-200/75 hover:text-slate-900 dark:hover:text-white"
                            }`}
                          >
                            <Wand2 className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onShare(item)}
                            aria-label="Share to social"
                            title="Share to social"
                            className="rounded-lg p-1.5 text-slate-500 dark:text-blue-200/75 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <Share2 className="h-4 w-4" />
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
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </motion.div>
        )}

        {!recentlyDeletedOpen && deletedItems.length > 0 && (
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 dark:border-blue-300/10 pt-4 text-xs text-slate-600 dark:text-blue-200/75">
            <span className="inline-flex items-center gap-2">
              <Trash2 className="h-3.5 w-3.5 text-slate-400 dark:text-blue-200/60" />
              <span>
                {deletedItems.length} wallpaper{deletedItems.length === 1 ? "" : "s"} in Recently Deleted (recoverable for {TRASH_RETENTION_DAYS} days)
              </span>
            </span>
            <button
              type="button"
              onClick={toggleRecentlyDeletedPanel}
              className="font-semibold text-blue-800 dark:text-amber-300 hover:underline cursor-pointer"
            >
              View Recently Deleted
            </button>
          </div>
        )}
      </MotionConfig>
    </section>
  );
}
