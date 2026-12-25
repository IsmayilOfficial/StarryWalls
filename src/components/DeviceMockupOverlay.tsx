import { useEffect, useState } from "react";
import {
  BatteryCharging,
  Calendar,
  Camera,
  Clock,
  Compass,
  FileText,
  Flashlight,
  Folder,
  Image,
  LayoutGrid,
  Music,
  Palette,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Volume2,
  Wifi,
} from "lucide-react";

export type MockupPlatform = "windows" | "android";
export type MockupScreenMode = "primary" | "lock";
export type MockupShellTone = "dark" | "light";

interface DeviceMockupOverlayProps {
  platform: MockupPlatform;
  screenMode: MockupScreenMode;
  shellTone: MockupShellTone;
  wallpaperTitle: string;
  compact?: boolean;
}

function useLiveClock(): Date {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  return now;
}

const WINDOWS_DESKTOP_ICONS = [
  { id: "recycle", label: "Recycle Bin", Icon: Trash2, accent: "text-sky-200" },
  { id: "starry", label: "StarryWalls", Icon: Sparkles, accent: "text-amber-300" },
  { id: "studio", label: "Atelier", Icon: Palette, accent: "text-indigo-200" },
  { id: "projects", label: "Projects", Icon: Folder, accent: "text-amber-200" },
  { id: "notes", label: "Notes.txt", Icon: FileText, accent: "text-slate-100" },
];

const ANDROID_HOME_APPS = [
  { id: "gallery", label: "Gallery", Icon: Image, bg: "bg-sky-500/85" },
  { id: "camera", label: "Camera", Icon: Camera, bg: "bg-slate-700/90" },
  { id: "notes", label: "Notes", Icon: FileText, bg: "bg-amber-500/90" },
  { id: "music", label: "Music", Icon: Music, bg: "bg-rose-500/85" },
  { id: "calendar", label: "Calendar", Icon: Calendar, bg: "bg-blue-600/85" },
  { id: "maps", label: "Maps", Icon: Compass, bg: "bg-emerald-600/85" },
  { id: "files", label: "Files", Icon: Folder, bg: "bg-indigo-500/85" },
  { id: "clock", label: "Clock", Icon: Clock, bg: "bg-slate-800/90" },
];

export function DeviceMockupOverlay({
  platform,
  screenMode,
  shellTone,
  wallpaperTitle,
  compact = false,
}: DeviceMockupOverlayProps) {
  const now = useLiveClock();
  const [startMenuOpen, setStartMenuOpen] = useState(false);
  const [notifDismissed, setNotifDismissed] = useState(false);

  const time24 = now.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const time12Short = now.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
  const dateShort = now.toLocaleDateString([], {
    month: "numeric",
    day: "numeric",
    year: "numeric",
  });
  const dateWeekday = now.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const dateLong = now.toLocaleDateString([], {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const isLightShell = shellTone === "light";

  if (platform === "android") {
    const [hoursStr, minsStr] = time24.split(":");
    const shellCardClass = isLightShell
      ? "bg-white/80 text-slate-900 border-white/70"
      : "bg-slate-950/65 text-white border-white/15";

    return (
      <div
        aria-label={`Android ${screenMode === "lock" ? "lock screen" : "home screen"} mockup`}
        className="absolute inset-0 z-10 flex flex-col justify-between select-none text-white"
      >
        {/* Top Android Status Bar */}
        <div
          className={`flex items-center justify-between bg-gradient-to-b from-black/45 to-transparent ${
            compact ? "px-3 pt-1.5 pb-2 text-[10px]" : "px-4 pt-2.5 pb-3 text-[11px]"
          } font-medium tracking-tight`}
        >
          <span className="font-mono-spec drop-shadow">{time12Short}</span>
          <div className="flex items-center gap-1.5 drop-shadow">
            <span className="text-[10px] font-semibold">5G</span>
            <Wifi className="h-3 w-3" />
            <span className="inline-flex items-center gap-0.5 font-mono-spec text-[10px]">
              88%
              <BatteryCharging className="h-3 w-3" />
            </span>
          </div>
        </div>

        {screenMode === "lock" ? (
          <div
            className={`flex flex-1 flex-col items-center justify-between ${
              compact ? "px-3 pb-2.5 pt-2" : "px-5 pb-3.5 pt-4"
            }`}
          >
            {/* Material Lock Screen Clock & Date */}
            <div className="flex flex-col items-center text-center drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)]">
              <div
                className={`font-mono-spec font-bold leading-none tracking-tight text-white ${
                  compact ? "text-3xl" : "text-5xl sm:text-6xl"
                }`}
              >
                {hoursStr}:{minsStr}
              </div>
              <p
                className={`mt-1.5 font-medium text-white/95 ${
                  compact ? "text-[11px]" : "text-xs sm:text-sm"
                }`}
              >
                {dateWeekday} · 64°F Clear
              </p>

              {/* Interactive Sample Notification Card */}
              {!compact && !notifDismissed && (
                <button
                  type="button"
                  onClick={() => setNotifDismissed(true)}
                  title="Click to dismiss preview notification"
                  className={`mt-5 w-full max-w-[230px] rounded-2xl border px-3 py-2.5 text-left backdrop-blur-md shadow-lg transition-transform hover:scale-[1.01] cursor-pointer ${shellCardClass}`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] opacity-75">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Sparkles className="h-3 w-3 text-amber-400" />
                      StarryWalls
                    </span>
                    <span>Now</span>
                  </div>
                  <p className="mt-0.5 text-[11px] font-semibold truncate">
                    {wallpaperTitle}
                  </p>
                  <p className="text-[10px] opacity-75">Tap to dismiss preview card</p>
                </button>
              )}
            </div>

            {/* Bottom Lock Screen Shortcuts & Gesture Bar */}
            <div className="flex w-full flex-col items-center gap-2.5">
              {!compact && (
                <div className="flex w-full items-center justify-between px-1">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md ${shellCardClass}`}
                  >
                    <Flashlight className="h-4 w-4" />
                  </span>
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md ${shellCardClass}`}
                  >
                    <Camera className="h-4 w-4" />
                  </span>
                </div>
              )}
              <div className="h-1 w-16 rounded-full bg-white/85 shadow" />
            </div>
          </div>
        ) : (
          <div
            className={`flex flex-1 flex-col justify-between ${
              compact ? "px-2.5 pb-2 pt-1" : "px-4 pb-3 pt-2"
            }`}
          >
            {/* At-a-Glance Widget + Search Widget */}
            <div className="flex flex-col gap-2.5">
              <div className="px-1 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
                <p className="text-xs font-semibold text-white">{dateWeekday}</p>
                <p className="text-[10px] text-white/85">64°F · Clear evening sky</p>
              </div>

              {!compact && (
                <div
                  className={`flex items-center justify-between rounded-2xl border px-3 py-2 text-[11px] backdrop-blur-md shadow-sm ${shellCardClass}`}
                >
                  <span className="inline-flex items-center gap-2 opacity-80">
                    <Search className="h-3.5 w-3.5" />
                    <span>Search apps &amp; web</span>
                  </span>
                  <span className="font-mono-spec text-[10px] opacity-65">G</span>
                </div>
              )}
            </div>

            {/* App Icons Grid */}
            <div className="grid grid-cols-4 gap-x-2 gap-y-3 my-auto py-2">
              {ANDROID_HOME_APPS.map(({ id, label, Icon, bg }) => (
                <div key={id} className="flex flex-col items-center gap-1">
                  <span
                    className={`flex items-center justify-center rounded-2xl text-white shadow-md ring-1 ring-white/20 ${bg} ${
                      compact ? "h-7 w-7" : "h-10 w-10"
                    }`}
                  >
                    <Icon className={compact ? "h-3.5 w-3.5" : "h-4.5 w-4.5"} />
                  </span>
                  {!compact && (
                    <span className="text-[10px] font-medium text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] truncate max-w-full">
                      {label}
                    </span>
                  )}
                </div>
              ))}
            </div>

            {/* Bottom Dock & Home Gesture Pill */}
            <div className="flex flex-col items-center gap-2">
              <div
                className={`grid w-full grid-cols-4 gap-2 rounded-2xl border px-2 py-2 backdrop-blur-md ${shellCardClass}`}
              >
                {[
                  { Icon: LayoutGrid, bg: "bg-blue-600/90" },
                  { Icon: Compass, bg: "bg-sky-500/90" },
                  { Icon: Camera, bg: "bg-slate-700/90" },
                  { Icon: Settings, bg: "bg-indigo-600/90" },
                ].map(({ Icon, bg }, idx) => (
                  <div key={idx} className="flex justify-center">
                    <span
                      className={`flex items-center justify-center rounded-xl text-white shadow ${bg} ${
                        compact ? "h-6 w-6" : "h-8 w-8"
                      }`}
                    >
                      <Icon className={compact ? "h-3 w-3" : "h-4 w-4"} />
                    </span>
                  </div>
                ))}
              </div>
              <div className="h-1 w-16 rounded-full bg-white/85 shadow" />
            </div>
          </div>
        )}
      </div>
    );
  }

  // Windows 11 Desktop & Lock Screen Mockup
  const taskbarClass = isLightShell
    ? "bg-white/78 text-slate-900 border-t border-white/60"
    : "bg-slate-950/72 text-white border-t border-white/15";

  const startCardClass = isLightShell
    ? "bg-white/90 text-slate-900 border-slate-200/80"
    : "bg-[#0d1734]/90 text-slate-100 border-white/15";

  if (screenMode === "lock") {
    return (
      <div
        aria-label="Windows lock screen mockup"
        className="absolute inset-0 z-10 flex flex-col justify-between p-5 sm:p-8 select-none text-white"
      >
        <div className="flex justify-end">
          <span className="text-[11px] font-medium text-white/80 drop-shadow">
            Windows Lock Preview
          </span>
        </div>

        <div className="my-auto flex flex-col items-center text-center drop-shadow-[0_3px_16px_rgba(0,0,0,0.7)]">
          <div
            className={`font-display font-bold leading-none tracking-tight ${
              compact ? "text-3xl" : "text-5xl sm:text-7xl"
            }`}
          >
            {time12Short}
          </div>
          <p className={`mt-2 font-medium text-white/95 ${compact ? "text-xs" : "text-base sm:text-lg"}`}>
            {dateLong}
          </p>
          {!compact && (
            <p className="mt-4 max-w-xs rounded-xl bg-black/35 px-3.5 py-2 text-xs text-white/90 backdrop-blur-md border border-white/15">
              Now displaying: {wallpaperTitle}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between text-white/90 drop-shadow">
          <span className="text-[11px] font-medium">{wallpaperTitle}</span>
          <div className="flex items-center gap-3">
            <Wifi className="h-4 w-4" />
            <BatteryCharging className="h-4 w-4" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      aria-label="Windows desktop mockup"
      className="absolute inset-0 z-10 flex flex-col justify-between select-none"
    >
      {/* Desktop Icons Column + Optional Interactive Start Menu */}
      <div className="relative flex-1 p-3 sm:p-4">
        <div className="flex flex-col items-start gap-2.5 sm:gap-3 w-20">
          {WINDOWS_DESKTOP_ICONS.map(({ id, label, Icon, accent }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (id === "starry") setStartMenuOpen((prev) => !prev);
              }}
              className="group flex w-16 flex-col items-center gap-1 rounded-lg px-1 py-1 text-center hover:bg-white/15 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-300 transition-colors cursor-pointer"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950/45 border border-white/15 backdrop-blur-xs shadow-sm">
                <Icon className={`h-4.5 w-4.5 ${accent}`} />
              </span>
              {!compact && (
                <span className="w-full truncate text-[10px] font-medium text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                  {label}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Interactive Frosted Start Menu Card */}
        {startMenuOpen && !compact && (
          <div
            className={`absolute bottom-2.5 left-1/2 -translate-x-1/2 w-72 rounded-2xl border p-3.5 shadow-2xl backdrop-blur-xl ${startCardClass}`}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-current/10">
              <span className="text-xs font-semibold">Pinned Apps</span>
              <button
                type="button"
                onClick={() => setStartMenuOpen(false)}
                className="text-[11px] opacity-70 hover:opacity-100 cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="mt-2.5 grid grid-cols-4 gap-2 text-center">
              {[
                { label: "Gallery", Icon: Image },
                { label: "Studio", Icon: Palette },
                { label: "Files", Icon: Folder },
                { label: "Settings", Icon: Settings },
              ].map(({ label, Icon }) => (
                <div
                  key={label}
                  className="flex flex-col items-center gap-1 rounded-lg p-1.5 hover:bg-current/10"
                >
                  <Icon className="h-4 w-4 opacity-85" />
                  <span className="text-[10px] opacity-85">{label}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Frosted Windows 11-Style Taskbar */}
      <div
        className={`flex items-center justify-between gap-2 px-3 backdrop-blur-xl ${
          compact ? "h-8" : "h-10 sm:h-11"
        } ${taskbarClass}`}
      >
        {/* Left Weather / Widget */}
        <div className="hidden sm:flex items-center gap-1.5 text-[11px] opacity-85 min-w-[76px]">
          <Sparkles className="h-3.5 w-3.5 text-amber-400 shrink-0" />
          <span className="font-medium truncate">64°F Clear</span>
        </div>

        {/* Center Start, Search & Pinned Icons */}
        <div className="flex items-center gap-1.5 mx-auto">
          <button
            type="button"
            onClick={() => setStartMenuOpen((prev) => !prev)}
            title="Toggle Start menu preview"
            aria-label="Toggle Windows Start menu preview"
            className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer ${
              startMenuOpen
                ? "bg-sky-500/25 text-sky-400"
                : "hover:bg-current/10"
            }`}
          >
            <LayoutGrid className="h-4 w-4 text-sky-400" />
          </button>

          {!compact && (
            <div
              className={`hidden sm:flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] w-28 ${
                isLightShell
                  ? "border-slate-300/80 bg-white/75 text-slate-600"
                  : "border-white/15 bg-white/10 text-slate-200/80"
              }`}
            >
              <Search className="h-3 w-3 shrink-0" />
              <span>Search</span>
            </div>
          )}

          {[Folder, Compass, Image, Music].map((PinnedIcon, idx) => (
            <span
              key={idx}
              className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-current/10 opacity-90"
            >
              <PinnedIcon className="h-3.5 w-3.5" />
            </span>
          ))}
        </div>

        {/* Right System Tray: Wi-Fi, Volume, Battery, Live Clock & Date */}
        <div className="flex items-center gap-2 text-[10px] opacity-90 shrink-0">
          {!compact && (
            <div className="hidden sm:flex items-center gap-1.5">
              <Wifi className="h-3 w-3" />
              <Volume2 className="h-3 w-3" />
              <BatteryCharging className="h-3 w-3" />
            </div>
          )}
          <div className="flex flex-col items-end leading-tight font-mono-spec">
            <span className="font-semibold">{time12Short}</span>
            {!compact && <span className="text-[9px] opacity-80">{dateShort}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
