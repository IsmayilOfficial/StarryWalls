import { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  CloudSun,
  History,
  ImagePlus,
  Monitor,
  Palette,
  Plus,
  Redo2,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
  X,
} from "lucide-react";
import { ARTISTIC_FILTERS, DEVICE_TARGETS, STYLE_PRESETS } from "../constants/presets";
import {
  DailyInspiration,
  DeviceCategory,
  PostProcessSettings,
  RecentPromptItem,
  SavedRecipe,
  StylePresetId,
  UploadedPhotoReference,
} from "../types/wallpaper";
import { SavedRecipesSection } from "./SavedRecipesSection";
import {
  applyPromptSuggestion,
  getPromptSuggestions,
  PromptSuggestion,
} from "../utils/promptSuggestions";
import { formatByteSize, processUploadedPhotoFile } from "../utils/photoRestyle";

interface ControlPanelProps {
  prompt: string;
  onPromptChange: (val: string) => void;
  stylePreset: StylePresetId;
  onStyleChange: (style: StylePresetId) => void;
  deviceCategory: DeviceCategory;
  onDeviceCategoryChange: (cat: DeviceCategory) => void;
  selectedDeviceId: string;
  onSelectDevice: (id: string) => void;
  customWidth: number;
  customHeight: number;
  onCustomDimensionsChange: (w: number, h: number) => void;
  autoEnhance: boolean;
  onToggleAutoEnhance: (val: boolean) => void;
  blendInspiration: boolean;
  onToggleBlendInspiration: (val: boolean) => void;
  highResMode: boolean;
  onToggleHighResMode: (val: boolean) => void;
  inspiration: DailyInspiration | null;
  onRefreshInspiration: () => void;
  isSurprising: boolean;
  onSurpriseMe: () => void;
  isEnhancing: boolean;
  onPreviewEnhance: () => void;
  postProcess: PostProcessSettings;
  onPostProcessChange: (next: PostProcessSettings) => void;
  isGenerating: boolean;
  onGenerate: () => void;
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  undoLabel: string | null;
  redoLabel: string | null;
  onUndo: () => void;
  onRedo: () => void;
  onOpenShortcuts: () => void;
  recentPrompts: RecentPromptItem[];
  onApplyRecentPrompt: (item: RecentPromptItem) => void;
  onClearRecentPrompts: () => void;
  savedRecipes: SavedRecipe[];
  recipesOpen: boolean;
  onToggleRecipesOpen: () => void;
  recipeSaveFormOpen: boolean;
  onOpenRecipeSaveForm: () => void;
  onCloseRecipeSaveForm: () => void;
  onSaveRecipe: (name: string) => void;
  onApplyRecipe: (recipe: SavedRecipe) => void;
  onOverwriteRecipe: (recipeId: string) => void;
  onRenameRecipe: (recipeId: string, name: string) => void;
  onDeleteRecipe: (recipeId: string) => void;
  cloudUserEmail: string | null;
  workspaceCloudSyncEnabled: boolean;
  isSyncingWorkspace: boolean;
  onToggleWorkspaceCloudSync: (enabled: boolean) => Promise<void>;
  onManualWorkspaceSync: () => Promise<void>;
  errorMessage: string | null;
  onDismissError: () => void;
  uploadedPhoto?: UploadedPhotoReference | null;
  onUploadPhoto?: (photo: UploadedPhotoReference | null) => void;
  onClearUploadedPhoto?: () => void;
}

export function ControlPanel({
  prompt,
  onPromptChange,
  stylePreset,
  onStyleChange,
  deviceCategory,
  onDeviceCategoryChange,
  selectedDeviceId,
  onSelectDevice,
  customWidth,
  customHeight,
  onCustomDimensionsChange,
  autoEnhance,
  onToggleAutoEnhance,
  blendInspiration,
  onToggleBlendInspiration,
  highResMode,
  onToggleHighResMode,
  inspiration,
  onRefreshInspiration,
  isSurprising,
  onSurpriseMe,
  isEnhancing,
  onPreviewEnhance,
  postProcess,
  onPostProcessChange,
  isGenerating,
  onGenerate,
  canUndo,
  canRedo,
  undoCount,
  undoLabel,
  redoLabel,
  onUndo,
  onRedo,
  onOpenShortcuts,
  recentPrompts,
  onApplyRecentPrompt,
  onClearRecentPrompts,
  savedRecipes,
  recipesOpen,
  onToggleRecipesOpen,
  recipeSaveFormOpen,
  onOpenRecipeSaveForm,
  onCloseRecipeSaveForm,
  onSaveRecipe,
  onApplyRecipe,
  onOverwriteRecipe,
  onRenameRecipe,
  onDeleteRecipe,
  cloudUserEmail,
  workspaceCloudSyncEnabled,
  isSyncingWorkspace,
  onToggleWorkspaceCloudSync,
  onManualWorkspaceSync,
  errorMessage,
  onDismissError,
  uploadedPhoto = null,
  onUploadPhoto,
  onClearUploadedPhoto,
}: ControlPanelProps) {
  const [postOpen, setPostOpen] = useState(false);
  const [recentOpen, setRecentOpen] = useState(false);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null);
  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  async function handlePhotoSelected(file: File) {
    setIsProcessingPhoto(true);
    setPhotoUploadError(null);
    try {
      const processed = await processUploadedPhotoFile(file);
      onUploadPhoto?.(processed);
    } catch (err) {
      setPhotoUploadError(
        err instanceof Error ? err.message : "Failed to load image file."
      );
    } finally {
      setIsProcessingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  }

  const { suggestions: promptSuggestions, activeMatchHint } = useMemo(
    () =>
      getPromptSuggestions({
        prompt,
        stylePreset,
        deviceCategory,
        limit: 6,
      }),
    [prompt, stylePreset, deviceCategory]
  );

  function handleInsertSuggestion(suggestion: PromptSuggestion) {
    const nextPrompt = applyPromptSuggestion(prompt, suggestion, 800);
    onPromptChange(nextPrompt);
    requestAnimationFrame(() => {
      const el = promptTextareaRef.current;
      if (el) {
        el.focus();
        const end = nextPrompt.length;
        el.setSelectionRange(end, end);
      }
    });
  }

  const windowsTargets = DEVICE_TARGETS.filter((d) => d.category === "windows");
  const androidTargets = DEVICE_TARGETS.filter((d) => d.category === "android");

  return (
    <aside
      aria-label="Wallpaper atelier controls"
      className="flex flex-col gap-5 rounded-2xl border border-slate-200 dark:border-blue-300/15 bg-white/90 dark:bg-[#0c1738]/90 p-5 shadow-sm"
    >
      {/* Studio History (Undo / Redo) */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-blue-300/10 pb-3">
        <div className="min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-blue-200/70 block">
            Studio History
          </span>
          <span className="text-[11px] text-slate-600 dark:text-blue-200/80 truncate block">
            {undoLabel ? `Last: ${undoLabel}` : `${undoCount} edits recorded`}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label={undoLabel ? `Undo ${undoLabel}` : "Undo"}
            title={undoLabel ? `Undo: ${undoLabel} (Ctrl+Z)` : "Nothing to undo (Ctrl+Z)"}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#111f48] px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#17295e] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label={redoLabel ? `Redo ${redoLabel}` : "Redo"}
            title={redoLabel ? `Redo: ${redoLabel} (Ctrl+Y)` : "Nothing to redo (Ctrl+Y)"}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#111f48] px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#17295e] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <Redo2 className="h-3.5 w-3.5" />
            <span>Redo</span>
          </button>
        </div>
      </div>

      {/* Photo Reference & Painterly Restyle Section */}
      <div className="flex flex-col gap-2 rounded-xl border border-slate-200/80 dark:border-blue-300/15 bg-slate-50/70 dark:bg-[#09122e] p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-amber-100">
            <Camera className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
            <span>Photo Reference &amp; Restyle</span>
          </span>
          {uploadedPhoto && (
            <button
              type="button"
              onClick={onClearUploadedPhoto}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-blue-200/70 hover:text-rose-600 dark:hover:text-rose-300 cursor-pointer"
            >
              <X className="h-3 w-3" />
              <span>Remove</span>
            </button>
          )}
        </div>

        {uploadedPhoto ? (
          <div className="flex items-center gap-3 rounded-lg border border-blue-800/20 dark:border-amber-400/25 bg-white dark:bg-[#0c1738] p-2">
            <img
              src={uploadedPhoto.thumbnailDataUrl || uploadedPhoto.dataUrl}
              alt={uploadedPhoto.name}
              className="h-12 w-12 rounded-md object-cover ring-1 ring-slate-900/10 dark:ring-white/10 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-900 dark:text-amber-50 truncate">
                {uploadedPhoto.name}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-blue-200/70">
                {uploadedPhoto.width}×{uploadedPhoto.height} · {formatByteSize(uploadedPhoto.sizeBytes)}
              </p>
              <p className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400 mt-0.5">
                Contours &amp; lighting preserved · Painterly restyle active
              </p>
            </div>
          </div>
        ) : (
          <div>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/avif,image/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  void handlePhotoSelected(e.target.files[0]);
                }
              }}
            />
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingPhoto(true);
              }}
              onDragLeave={() => setIsDraggingPhoto(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingPhoto(false);
                if (e.dataTransfer.files?.[0]) {
                  void handlePhotoSelected(e.dataTransfer.files[0]);
                }
              }}
              onClick={() => photoInputRef.current?.click()}
              className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed py-3 px-3 text-center transition-colors cursor-pointer ${
                isDraggingPhoto
                  ? "border-amber-500 bg-amber-50/50 dark:bg-amber-400/10"
                  : "border-slate-300 dark:border-blue-300/25 hover:border-slate-400 dark:hover:border-blue-300/40 bg-white/60 dark:bg-[#0c1738]/60"
              }`}
            >
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-900 dark:text-amber-300">
                <ImagePlus className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {isProcessingPhoto ? "Processing photo..." : "Upload photo to transform"}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-blue-200/70 max-w-[260px]">
                Drop or browse a landscape or memory to restyle into an artistic wallpaper
              </p>
            </div>
            {photoUploadError && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
                {photoUploadError}
              </p>
            )}
          </div>
        )}
      </div>

      {/* 1. Prompt & Surprise Me */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="wallpaper-prompt"
            className="text-xs font-semibold tracking-wide text-slate-800 dark:text-amber-100"
          >
            {uploadedPhoto ? "Creative Direction (Optional)" : "Describe Your Vision"}
          </label>
          <button
            type="button"
            onClick={onSurpriseMe}
            disabled={isSurprising || isGenerating}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#132351] px-2.5 py-1.5 text-xs font-semibold text-blue-900 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-[#1a2e68] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{isSurprising ? "Dreaming..." : "Surprise me"}</span>
          </button>
        </div>

        <textarea
          ref={promptTextareaRef}
          id="wallpaper-prompt"
          rows={3}
          maxLength={800}
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
          placeholder={
            uploadedPhoto
              ? "Optional creative notes (e.g., golden lantern stars, sunset reflections) to steer the restyle..."
              : "e.g., A stone observatory above swirling cobalt clouds with golden lantern stars..."
          }
          className="w-full resize-none rounded-xl border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#081028] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-blue-200/40 focus:border-blue-700 dark:focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 dark:focus:ring-amber-400/25"
        />

        {/* Real-time Context-Aware Prompt Suggestions */}
        {promptSuggestions.length > 0 && (
          <div
            aria-label="Prompt modifier suggestions"
            className="flex flex-col gap-1.5 pt-0.5"
          >
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-slate-600 dark:text-blue-200/80">
                Suggested modifiers
              </span>
              {activeMatchHint && (
                <span className="truncate text-slate-500 dark:text-blue-200/60">
                  {activeMatchHint}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {promptSuggestions.map((suggestion) => (
                <button
                  key={suggestion.id}
                  type="button"
                  onClick={() => handleInsertSuggestion(suggestion)}
                  title={`${suggestion.category} · ${suggestion.reason}`}
                  aria-label={`Insert ${suggestion.label} (${suggestion.reason})`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-blue-300/18 bg-slate-50 dark:bg-[#091331] px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-blue-100 hover:border-blue-600/50 dark:hover:border-amber-400/55 hover:bg-blue-50/70 dark:hover:bg-[#132456] hover:text-blue-950 dark:hover:text-amber-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  <Plus className="h-3 w-3 text-blue-700 dark:text-amber-300 shrink-0" />
                  <span>{suggestion.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Auto-Enhance & Live Inspiration toggles */}
        <div className="flex flex-col gap-2 pt-0.5">
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={autoEnhance}
                onChange={(e) => onToggleAutoEnhance(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-amber-500 cursor-pointer"
              />
              <span>Auto-enhance prompt</span>
            </label>

            <button
              type="button"
              onClick={onPreviewEnhance}
              disabled={isEnhancing || !prompt.trim()}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-800 dark:text-amber-300 hover:underline disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Wand2 className="h-3 w-3" />
              <span>{isEnhancing ? "Refining..." : "Refine text"}</span>
            </button>
          </div>

          <div className="flex items-start justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-blue-300/12 bg-slate-50/80 dark:bg-[#09122e] p-2.5">
            <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={blendInspiration}
                onChange={(e) => onToggleBlendInspiration(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-amber-500 cursor-pointer shrink-0"
              />
              <span className="leading-snug">
                <span className="font-semibold block text-slate-800 dark:text-amber-100">
                  Blend live sky &amp; daily theme
                </span>
                <span className="text-[11px] text-slate-500 dark:text-blue-200/70">
                  {inspiration
                    ? `${inspiration.locationLabel} · ${inspiration.weatherSummary}`
                    : "Fetching seasonal & atmospheric mood..."}
                </span>
              </span>
            </label>

            <button
              type="button"
              onClick={onRefreshInspiration}
              aria-label="Refresh daily inspiration"
              className="rounded-md p-1.5 text-slate-500 dark:text-blue-200/70 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
            >
              <CloudSun className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Recent Successful Prompts Panel (Last 10) */}
      <div className="flex flex-col gap-2 border-t border-slate-200/70 dark:border-blue-300/10 pt-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setRecentOpen((prev) => !prev)}
            aria-expanded={recentOpen}
            className="flex flex-1 items-center justify-between gap-2 text-xs font-semibold tracking-wide text-slate-800 dark:text-amber-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded"
          >
            <span className="inline-flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
              <span>Recent Prompts</span>
              <span className="font-mono-spec text-[11px] font-normal text-slate-500 dark:text-blue-200/65">
                {recentPrompts.length}/10
              </span>
            </span>
            {recentOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {recentPrompts.length > 0 && (
            <button
              type="button"
              onClick={onClearRecentPrompts}
              title="Clear recent prompts"
              aria-label="Clear recent prompts"
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-slate-500 dark:text-blue-200/65 hover:text-rose-600 dark:hover:text-rose-300 transition-colors cursor-pointer shrink-0"
            >
              <Trash2 className="h-3 w-3" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {recentOpen && (
          <div aria-label="Recent successful prompts">
            {recentPrompts.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 dark:border-blue-300/15 bg-slate-50/60 dark:bg-[#081028]/70 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500 dark:text-blue-200/65">
                Your last 10 successful prompts will appear here after generation so you can re-apply them in one click.
              </p>
            ) : (
              <div className="max-h-52 overflow-y-auto flex flex-col gap-1.5 pr-0.5">
                {recentPrompts.map((item) => {
                  const isCurrent = item.prompt.trim() === prompt.trim();
                  const timeLabel = (() => {
                    try {
                      return new Date(item.timestamp).toLocaleTimeString([], {
                        hour: "numeric",
                        minute: "2-digit",
                      });
                    } catch {
                      return "";
                    }
                  })();

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onApplyRecentPrompt(item)}
                      title="Click to re-apply this prompt to the current studio session"
                      className={`group flex flex-col gap-1 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                        isCurrent
                          ? "border-blue-800 dark:border-amber-400 bg-blue-50/90 dark:bg-[#172a61]"
                          : "border-slate-200/90 dark:border-blue-300/15 bg-slate-50/80 dark:bg-[#09122e] hover:border-blue-400/60 dark:hover:border-amber-400/50 hover:bg-white dark:hover:bg-[#101e46]"
                      }`}
                    >
                      <span className="line-clamp-2 text-xs font-medium leading-snug text-slate-800 dark:text-slate-100">
                        {item.prompt}
                      </span>
                      <span className="flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-blue-200/65">
                        <span className="truncate">
                          {item.stylePreset}
                          {timeLabel ? ` · ${timeLabel}` : ""}
                        </span>
                        <span
                          className={`inline-flex items-center gap-0.5 font-semibold shrink-0 ${
                            isCurrent
                              ? "text-blue-900 dark:text-amber-300"
                              : "text-blue-700 dark:text-amber-300/90 opacity-80 group-hover:opacity-100"
                          }`}
                        >
                          {isCurrent && <Check className="h-3 w-3" />}
                          <span>{isCurrent ? "Active" : "Apply"}</span>
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Saved Prompt & Finish Recipes */}
      <SavedRecipesSection
        recipes={savedRecipes}
        isOpen={recipesOpen}
        onToggleOpen={onToggleRecipesOpen}
        saveFormOpen={recipeSaveFormOpen}
        onOpenSaveForm={onOpenRecipeSaveForm}
        onCloseSaveForm={onCloseRecipeSaveForm}
        currentPrompt={prompt}
        activeSummary={`${stylePreset} · ${
          deviceCategory === "custom"
            ? `${customWidth}×${customHeight}`
            : DEVICE_TARGETS.find((d) => d.id === selectedDeviceId)?.label ?? deviceCategory
        }${
          postProcess.artisticFilter !== "none" ? ` · ${postProcess.artisticFilter}` : ""
        }${postProcess.blurPx > 0 ? ` · Blur ${postProcess.blurPx}px` : ""}${
          postProcess.dimPercent > 0 ? ` · Dim ${postProcess.dimPercent}%` : ""
        }`}
        onSaveRecipe={onSaveRecipe}
        onApplyRecipe={onApplyRecipe}
        onOverwriteRecipe={onOverwriteRecipe}
        onRenameRecipe={onRenameRecipe}
        onDeleteRecipe={onDeleteRecipe}
        cloudUserEmail={cloudUserEmail}
        cloudSyncEnabled={workspaceCloudSyncEnabled}
        isSyncingCloud={isSyncingWorkspace}
        onToggleCloudSync={onToggleWorkspaceCloudSync}
        onManualSyncCloud={onManualWorkspaceSync}
      />

      {/* 2. Style Presets */}
      <div className="flex flex-col gap-2.5 border-t border-slate-200/70 dark:border-blue-300/10 pt-4">
        <span className="text-xs font-semibold tracking-wide text-slate-800 dark:text-amber-100">
          Painterly &amp; Visual Style
        </span>
        <div className="grid grid-cols-2 gap-2">
          {STYLE_PRESETS.map((preset) => {
            const active = stylePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onStyleChange(preset.id)}
                title={preset.note}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-medium transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  active
                    ? "border-blue-800 dark:border-amber-400 bg-blue-50 dark:bg-[#172a61] text-blue-950 dark:text-amber-200 shadow-sm"
                    : "border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#09122e] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-blue-300/35"
                }`}
              >
                <span className="flex -space-x-1 shrink-0" aria-hidden="true">
                  {preset.palette.map((hex) => (
                    <span
                      key={hex}
                      style={{ backgroundColor: hex }}
                      className="h-3 w-3 rounded-full ring-1 ring-white/40 dark:ring-black/40"
                    />
                  ))}
                </span>
                <span className="truncate">{preset.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Device Targets */}
      <div className="flex flex-col gap-3 border-t border-slate-200/70 dark:border-blue-300/10 pt-4">
        <span className="text-xs font-semibold tracking-wide text-slate-800 dark:text-amber-100">
          Device Target
        </span>

        {/* Category segmented bar */}
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 dark:bg-[#070f26] p-1 border border-slate-200/80 dark:border-blue-300/12">
          {(
            [
              { id: "windows", label: "Windows", Icon: Monitor },
              { id: "android", label: "Android", Icon: Smartphone },
              { id: "custom", label: "Custom", Icon: SlidersHorizontal },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = deviceCategory === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onDeviceCategoryChange(id)}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-white dark:bg-[#152557] text-blue-950 dark:text-amber-300 shadow-sm"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* One-click resolution buttons */}
        {deviceCategory === "windows" && (
          <div className="grid grid-cols-2 gap-2">
            {windowsTargets.map((target) => {
              const active = selectedDeviceId === target.id;
              return (
                <button
                  key={target.id}
                  type="button"
                  onClick={() => onSelectDevice(target.id)}
                  className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                    active
                      ? "border-blue-800 dark:border-amber-400 bg-blue-50 dark:bg-[#172a61]"
                      : "border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#09122e] hover:border-slate-300 dark:hover:border-blue-300/35"
                  }`}
                >
                  <span className="font-mono-spec text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {target.label}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-blue-200/70 whitespace-nowrap">
                    {target.sublabel} · {target.aspectNote}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {deviceCategory === "android" && (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-3 gap-2">
              {androidTargets.map((target) => {
                const active = selectedDeviceId === target.id;
                return (
                  <button
                    key={target.id}
                    type="button"
                    onClick={() => onSelectDevice(target.id)}
                    className={`flex flex-col items-start rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      active
                        ? "border-blue-800 dark:border-amber-400 bg-blue-50 dark:bg-[#172a61]"
                        : "border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#09122e] hover:border-slate-300 dark:hover:border-blue-300/35"
                    }`}
                  >
                    <span className="font-mono-spec text-[11px] font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {target.label}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-blue-200/70 whitespace-nowrap">
                      {target.aspectNote}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-blue-200/70">
              Portrait safe-zone framing keeps your focal subject clear of the clock and bottom navigation dock.
            </p>
          </div>
        )}

        {deviceCategory === "custom" && (
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="custom-w"
                className="block text-[11px] font-medium text-slate-600 dark:text-blue-200/75 mb-1"
              >
                Width (px)
              </label>
              <input
                id="custom-w"
                type="number"
                min={256}
                max={7680}
                value={customWidth}
                onChange={(e) =>
                  onCustomDimensionsChange(Number(e.target.value) || 1920, customHeight)
                }
                className="font-mono-spec w-full rounded-lg border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#081028] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label
                htmlFor="custom-h"
                className="block text-[11px] font-medium text-slate-600 dark:text-blue-200/75 mb-1"
              >
                Height (px)
              </label>
              <input
                id="custom-h"
                type="number"
                min={256}
                max={4320}
                value={customHeight}
                onChange={(e) =>
                  onCustomDimensionsChange(customWidth, Number(e.target.value) || 1080)
                }
                className="font-mono-spec w-full rounded-lg border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#081028] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        )}
      </div>

      {/* 4. Artistic Filters (real-time CSS preview + export) */}
      <div className="flex flex-col gap-2.5 border-t border-slate-200/70 dark:border-blue-300/10 pt-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-800 dark:text-amber-100">
            <Palette className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
            <span>Artistic Filters</span>
          </span>
          {postProcess.artisticFilter !== "none" && (
            <button
              type="button"
              onClick={() =>
                onPostProcessChange({ ...postProcess, artisticFilter: "none" })
              }
              className="text-[11px] font-semibold text-blue-800 dark:text-amber-300 hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {ARTISTIC_FILTERS.map((filter) => {
            const active = postProcess.artisticFilter === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onPostProcessChange({ ...postProcess, artisticFilter: filter.id })
                }
                className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap truncate cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  active
                    ? "border-blue-800 dark:border-amber-400 bg-blue-50 dark:bg-[#172a61] text-blue-950 dark:text-amber-200 shadow-sm"
                    : "border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#09122e] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-blue-300/35"
                }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Post-Processing Controls */}
      <div className="flex flex-col gap-3 border-t border-slate-200/70 dark:border-blue-300/10 pt-4">
        <button
          type="button"
          onClick={() => setPostOpen((prev) => !prev)}
          className="flex items-center justify-between text-xs font-semibold tracking-wide text-slate-800 dark:text-amber-100 cursor-pointer"
        >
          <span>Post-Processing &amp; Readability</span>
          {postOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {postOpen && (
          <div className="flex flex-col gap-3 pt-1">
            <div>
              <div className="flex justify-between text-[11px] text-slate-600 dark:text-blue-200/80 mb-1">
                <span>Icon Readability Blur</span>
                <span className="font-mono-spec">{postProcess.blurPx}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                step={1}
                value={postProcess.blurPx}
                onChange={(e) =>
                  onPostProcessChange({ ...postProcess, blurPx: Number(e.target.value) })
                }
                className="starry-slider w-full bg-slate-200 dark:bg-[#192b63]"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-600 dark:text-blue-200/80 mb-1">
                <span>Ambient Dimming</span>
                <span className="font-mono-spec">{postProcess.dimPercent}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={70}
                step={2}
                value={postProcess.dimPercent}
                onChange={(e) =>
                  onPostProcessChange({ ...postProcess, dimPercent: Number(e.target.value) })
                }
                className="starry-slider w-full bg-slate-200 dark:bg-[#192b63]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-blue-200/80 mb-1">
                <label htmlFor="impasto-intensity-slider">Impasto Stroke Depth</label>
                <span className="font-mono-spec">
                  {postProcess.impastoPreview ? `${postProcess.impastoIntensity}%` : "Off"}
                </span>
              </div>
              <input
                id="impasto-intensity-slider"
                type="range"
                min={0}
                max={100}
                step={2}
                aria-label="Impasto texture overlay intensity"
                value={postProcess.impastoPreview ? postProcess.impastoIntensity : 0}
                onChange={(e) => {
                  const nextVal = Number(e.target.value);
                  onPostProcessChange({
                    ...postProcess,
                    impastoPreview: nextVal > 0,
                    impastoIntensity:
                      nextVal > 0 ? nextVal : postProcess.impastoIntensity,
                  });
                }}
                className="starry-slider w-full bg-slate-200 dark:bg-[#192b63]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[11px] text-slate-600 dark:text-blue-200/80 mb-1">
                  <span>Crop Pan X</span>
                  <span className="font-mono-spec">{Math.round(postProcess.focalX * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={postProcess.focalX}
                  onChange={(e) =>
                    onPostProcessChange({ ...postProcess, focalX: Number(e.target.value) })
                  }
                  className="starry-slider w-full bg-slate-200 dark:bg-[#192b63]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-600 dark:text-blue-200/80 mb-1">
                  <span>Crop Pan Y</span>
                  <span className="font-mono-spec">{Math.round(postProcess.focalY * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={postProcess.focalY}
                  onChange={(e) =>
                    onPostProcessChange({ ...postProcess, focalY: Number(e.target.value) })
                  }
                  className="starry-slider w-full bg-slate-200 dark:bg-[#192b63]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={postProcess.vignette}
                  onChange={(e) =>
                    onPostProcessChange({ ...postProcess, vignette: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 accent-amber-500 cursor-pointer"
                />
                <span>Soft vignette</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={postProcess.showSafeZoneOverlay}
                  onChange={(e) =>
                    onPostProcessChange({
                      ...postProcess,
                      showSafeZoneOverlay: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 accent-amber-500 cursor-pointer"
                />
                <span>Safe-zone grid</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={postProcess.watermarkEnabled}
                  onChange={(e) =>
                    onPostProcessChange({
                      ...postProcess,
                      watermarkEnabled: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 accent-amber-500 cursor-pointer"
                />
                <span>Watermark</span>
              </label>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={highResMode}
                onChange={(e) => onToggleHighResMode(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-amber-500 cursor-pointer"
              />
              <span>Ultra-HD native 4K studio model (requires billing key)</span>
            </label>
          </div>
        )}
      </div>

      {/* Friendly error alert with retry */}
      {errorMessage && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-xl border border-rose-400/40 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-900 dark:text-rose-200"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <p className="leading-relaxed">{errorMessage}</p>
          </div>
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onDismissError}
              className="font-medium text-rose-700 dark:text-rose-300 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={onGenerate}
              className="inline-flex items-center gap-1 font-semibold text-rose-800 dark:text-amber-300 hover:underline cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      )}

      {/* 5. Primary Generate CTA */}
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={onGenerate}
          disabled={isGenerating || (!uploadedPhoto && !prompt.trim())}
          title={
            uploadedPhoto
              ? `Transform ${uploadedPhoto.name} into ${stylePreset} (Ctrl+Enter)`
              : "Generate Wallpaper (Ctrl+Enter)"
          }
          className="adaptive-accent-cta w-full rounded-xl bg-blue-900 dark:bg-amber-400 px-5 py-3.5 text-sm font-bold text-white dark:text-[#071029] shadow-md hover:bg-blue-800 dark:hover:bg-amber-300 disabled:opacity-50 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          {isGenerating
            ? uploadedPhoto
              ? `Restyling into ${stylePreset}...`
              : "Painting Wallpaper..."
            : uploadedPhoto
              ? `Restyle Photo · ${stylePreset}`
              : "Generate Wallpaper"}
        </button>
        <p className="text-center text-[11px] text-slate-500 dark:text-blue-200/60">
          Ctrl+Enter generate · Ctrl+S save ·{" "}
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="font-semibold text-blue-800 dark:text-amber-300 hover:underline cursor-pointer"
          >
            Ctrl+/ shortcuts
          </button>
        </p>
      </div>
    </aside>
  );
}
