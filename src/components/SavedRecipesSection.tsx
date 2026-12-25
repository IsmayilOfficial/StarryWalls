import { useState } from "react";
import {
  Bookmark,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  Pencil,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { SavedRecipe } from "../types/wallpaper";

interface SavedRecipesSectionProps {
  recipes: SavedRecipe[];
  isOpen: boolean;
  onToggleOpen: () => void;
  saveFormOpen: boolean;
  onOpenSaveForm: () => void;
  onCloseSaveForm: () => void;
  currentPrompt: string;
  activeSummary: string;
  onSaveRecipe: (name: string) => void;
  onApplyRecipe: (recipe: SavedRecipe) => void;
  onOverwriteRecipe: (recipeId: string) => void;
  onRenameRecipe: (recipeId: string, name: string) => void;
  onDeleteRecipe: (recipeId: string) => void;
  cloudUserEmail: string | null;
  cloudSyncEnabled: boolean;
  isSyncingCloud: boolean;
  onToggleCloudSync: (enabled: boolean) => Promise<void>;
  onManualSyncCloud: () => Promise<void>;
}

function summarizeRecipeFinish(recipe: SavedRecipe): string {
  const parts: string[] = [recipe.stylePreset];
  if (recipe.postProcess.artisticFilter !== "none") {
    parts.push(recipe.postProcess.artisticFilter);
  }
  if (recipe.postProcess.blurPx > 0) parts.push(`Blur ${recipe.postProcess.blurPx}px`);
  if (recipe.postProcess.dimPercent > 0) parts.push(`Dim ${recipe.postProcess.dimPercent}%`);
  if (recipe.postProcess.impastoPreview && recipe.postProcess.impastoIntensity > 0) {
    parts.push(`Impasto ${recipe.postProcess.impastoIntensity}%`);
  }
  if (recipe.postProcess.watermarkEnabled) parts.push("Watermark");
  return parts.join(" · ");
}

export function SavedRecipesSection({
  recipes,
  isOpen,
  onToggleOpen,
  saveFormOpen,
  onOpenSaveForm,
  onCloseSaveForm,
  currentPrompt,
  activeSummary,
  onSaveRecipe,
  onApplyRecipe,
  onOverwriteRecipe,
  onRenameRecipe,
  onDeleteRecipe,
  cloudUserEmail,
  cloudSyncEnabled,
  isSyncingCloud,
  onToggleCloudSync,
  onManualSyncCloud,
}: SavedRecipesSectionProps) {
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [syncError, setSyncError] = useState<string | null>(null);

  function handleSubmitNew(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || !currentPrompt.trim()) return;
    onSaveRecipe(trimmed.slice(0, 64));
    setNewName("");
    onCloseSaveForm();
  }

  function handleCommitRename(id: string) {
    const trimmed = editingName.trim();
    if (trimmed) {
      onRenameRecipe(id, trimmed.slice(0, 64));
    }
    setEditingId(null);
    setEditingName("");
  }

  async function handleToggleSync() {
    setSyncError(null);
    try {
      await onToggleCloudSync(!cloudSyncEnabled);
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : "Could not update cloud sync right now."
      );
    }
  }

  async function handleManualSync() {
    setSyncError(null);
    try {
      await onManualSyncCloud();
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : "Could not sync recipes right now."
      );
    }
  }

  return (
    <div className="flex flex-col gap-2 border-t border-slate-200/70 dark:border-blue-300/10 pt-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={isOpen}
          className="flex flex-1 items-center justify-between gap-2 rounded text-xs font-semibold tracking-wide text-slate-800 dark:text-amber-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          <span className="inline-flex items-center gap-1.5">
            <Bookmark className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
            <span>Saved Recipes</span>
            <span className="font-mono-spec text-[11px] font-normal text-slate-500 dark:text-blue-200/65">
              {recipes.length}
            </span>
          </span>
          {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={() => {
            if (!isOpen) onToggleOpen();
            onOpenSaveForm();
          }}
          disabled={!currentPrompt.trim()}
          title="Save current prompt, style, target, and finishing settings"
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-semibold text-blue-800 dark:text-amber-300 hover:bg-blue-50 dark:hover:bg-[#172a61] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BookmarkPlus className="h-3.5 w-3.5" />
          <span>Save</span>
        </button>
      </div>

      {isOpen && (
        <div className="flex flex-col gap-2.5">
          {saveFormOpen && (
            <form
              onSubmit={handleSubmitNew}
              className="flex flex-col gap-2 rounded-xl border border-blue-200 dark:border-amber-400/35 bg-blue-50/60 dark:bg-[#091331] p-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-blue-950 dark:text-amber-200">
                  Save current setup as recipe
                </span>
                <button
                  type="button"
                  onClick={onCloseSaveForm}
                  aria-label="Cancel saving recipe"
                  className="rounded p-0.5 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-blue-200/70 truncate">
                {activeSummary}
              </p>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  maxLength={64}
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., Cozy Midnight Desk"
                  aria-label="Recipe name"
                  className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-blue-300/20 bg-white dark:bg-[#071029] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-blue-200/40 focus:border-blue-700 dark:focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!newName.trim()}
                  className="rounded-lg bg-blue-900 dark:bg-amber-400 px-3 py-1.5 text-xs font-semibold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          {recipes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 dark:border-blue-300/15 bg-slate-50/60 dark:bg-[#081028]/70 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500 dark:text-blue-200/65">
              Save a prompt along with its style, device target, and finishing sliders to reuse your favorite setup in one click.
            </p>
          ) : (
            <div className="max-h-56 overflow-y-auto flex flex-col gap-1.5 pr-0.5">
              {recipes.map((recipe) => {
                const isEditing = editingId === recipe.id;
                return (
                  <div
                    key={recipe.id}
                    className="flex flex-col gap-1.5 rounded-xl border border-slate-200/90 dark:border-blue-300/15 bg-slate-50/80 dark:bg-[#09122e] p-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      {isEditing ? (
                        <div className="flex flex-1 items-center gap-1">
                          <input
                            type="text"
                            maxLength={64}
                            autoFocus
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleCommitRename(recipe.id);
                              } else if (e.key === "Escape") {
                                setEditingId(null);
                              }
                            }}
                            aria-label="Rename recipe"
                            className="flex-1 min-w-0 rounded border border-blue-600 dark:border-amber-400 bg-white dark:bg-[#071029] px-2 py-0.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleCommitRename(recipe.id)}
                            aria-label="Confirm rename"
                            className="rounded p-1 text-blue-800 dark:text-amber-300 hover:bg-blue-50 dark:hover:bg-[#172a61] cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-900 dark:text-amber-50 truncate">
                            {recipe.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-blue-200/65 truncate">
                            {summarizeRecipeFinish(recipe)}
                          </p>
                        </div>
                      )}

                      {!isEditing && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(recipe.id);
                              setEditingName(recipe.name);
                            }}
                            title="Rename recipe"
                            aria-label={`Rename ${recipe.name}`}
                            className="rounded p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRecipe(recipe.id)}
                            title="Delete recipe"
                            aria-label={`Delete ${recipe.name}`}
                            className="rounded p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>

                    <p className="line-clamp-1 text-[11px] text-slate-600 dark:text-blue-200/75">
                      {recipe.prompt}
                    </p>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onOverwriteRecipe(recipe.id)}
                        title="Update this recipe with current prompt, style, target, and finishing settings"
                        className="text-[11px] font-medium text-slate-500 dark:text-blue-200/65 hover:text-slate-900 dark:hover:text-white hover:underline cursor-pointer"
                      >
                        Update with current
                      </button>
                      <button
                        type="button"
                        onClick={() => onApplyRecipe(recipe)}
                        className="rounded-lg border border-blue-200 dark:border-amber-400/35 bg-white dark:bg-[#13224f] px-2.5 py-1 text-[11px] font-semibold text-blue-900 dark:text-amber-200 hover:bg-blue-50 dark:hover:bg-[#172a61] transition-colors cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Optional Cloud Sync row (local-first default) */}
          <div className="flex flex-col gap-1.5 rounded-xl border border-slate-200/80 dark:border-blue-300/12 bg-slate-50/70 dark:bg-[#081028]/80 px-2.5 py-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={isSyncingCloud}
                onClick={() => void handleToggleSync()}
                aria-pressed={cloudSyncEnabled}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:text-blue-900 dark:hover:text-amber-200 cursor-pointer disabled:opacity-50"
              >
                {cloudSyncEnabled ? (
                  <Cloud className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                ) : (
                  <CloudOff className="h-3.5 w-3.5 text-slate-400" />
                )}
                <span>
                  {cloudSyncEnabled
                    ? "Cloud Sync: On"
                    : "Local only · Enable Cloud Sync"}
                </span>
              </button>

              {cloudSyncEnabled && (
                <button
                  type="button"
                  disabled={isSyncingCloud}
                  onClick={() => void handleManualSync()}
                  title="Sync saved recipes and preferences now"
                  aria-label="Sync recipes and preferences now"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-800 dark:text-amber-300 hover:underline disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${isSyncingCloud ? "animate-spin" : ""}`} />
                  <span>{isSyncingCloud ? "Syncing" : "Sync"}</span>
                </button>
              )}
            </div>
            <p className="text-[10px] text-slate-500 dark:text-blue-200/60">
              {cloudSyncEnabled
                ? cloudUserEmail
                  ? `Auto-syncs recipes & preferences to ${cloudUserEmail}`
                  : "Auto-sync paused until you sign in with Google"
                : "Saved locally in this browser. Turn on anytime to auto-sync recipes & preferences when signed in."}
            </p>
            {syncError && (
              <p className="text-[10px] text-rose-600 dark:text-rose-300">{syncError}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
