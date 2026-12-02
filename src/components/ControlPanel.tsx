import { useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  CloudSun,
  Monitor,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Wand2,
} from "lucide-react";
import { DEVICE_TARGETS, STYLE_PRESETS } from "../constants/presets";
import {
  DailyInspiration,
  DeviceCategory,
  PostProcessSettings,
  StylePresetId,
} from "../types/wallpaper";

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
  errorMessage: string | null;
  onDismissError: () => void;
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
  errorMessage,
  onDismissError,
}: ControlPanelProps) {
  const [postOpen, setPostOpen] = useState(true);

  const windowsTargets = DEVICE_TARGETS.filter((d) => d.category === "windows");
  const androidTargets = DEVICE_TARGETS.filter((d) => d.category === "android");
  const isPortrait =
    deviceCategory === "android" || (deviceCategory === "custom" && customHeight > customWidth);

  return (
    <aside
      aria-label="Wallpaper atelier controls"
      className="flex flex-col gap-5 rounded-2xl border border-slate-200 dark:border-blue-300/15 bg-white/90 dark:bg-[#0c1738]/90 p-5 shadow-sm"
    >
      {/* 1. Prompt & Surprise Me */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="wallpaper-prompt"
            className="text-xs font-semibold tracking-wide text-slate-800 dark:text-amber-100"
          >
            Describe Your Vision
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
          id="wallpaper-prompt"
          rows={3}
          maxLength={800}
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
          placeholder="e.g., A stone observatory above swirling cobalt clouds with golden lantern stars..."
          className="w-full resize-none rounded-xl border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#081028] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-blue-200/40 focus:border-blue-700 dark:focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 dark:focus:ring-amber-400/25"
        />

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

      {/* 4. Post-Processing Controls */}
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

              {isPortrait && (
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
                  <span>Safe-zone guide</span>
                </label>
              )}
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
      <button
        type="button"
        onClick={onGenerate}
        disabled={isGenerating || !prompt.trim()}
        className="w-full rounded-xl bg-blue-900 dark:bg-amber-400 px-5 py-3.5 text-sm font-bold text-white dark:text-[#071029] shadow-md hover:bg-blue-800 dark:hover:bg-amber-300 disabled:opacity-50 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      >
        {isGenerating ? "Painting Wallpaper..." : "Generate Wallpaper"}
      </button>
    </aside>
  );
}
