import { Keyboard, X } from "lucide-react";

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

interface ShortcutEntry {
  keys: string[];
  description: string;
  context?: string;
}

interface ShortcutGroup {
  title: string;
  items: ShortcutEntry[];
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: "Studio Creation & Export",
    items: [
      {
        keys: ["Ctrl", "Enter"],
        description: "Generate wallpaper from the current prompt & style",
        context: "Studio",
      },
      {
        keys: ["Ctrl", "S"],
        description: "Save active wallpaper as a PNG at exact target resolution",
        context: "Global",
      },
    ],
  },
  {
    title: "Studio History",
    items: [
      {
        keys: ["Ctrl", "Z"],
        description: "Undo last prompt edit, style, target, filter, or framing tweak",
        context: "Studio",
      },
      {
        keys: ["Ctrl", "Y"],
        description: "Redo undone studio action (also Ctrl + Shift + Z)",
        context: "Studio",
      },
    ],
  },
  {
    title: "Crop & Inspection",
    items: [
      {
        keys: ["←", "→", "↑", "↓"],
        description: "Nudge crop frame when the Crop Overlay window is focused",
        context: "Crop Overlay",
      },
      {
        keys: ["Ctrl", "/"],
        description: "Toggle this Keyboard Shortcuts cheat sheet",
        context: "Global",
      },
      {
        keys: ["Esc"],
        description: "Close active modal, fullscreen lightbox, or dismiss notices",
        context: "Global",
      },
    ],
  },
];

export function KeyboardShortcutsModal({
  open,
  onClose,
}: KeyboardShortcutsModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-blue-300/20 bg-white dark:bg-[#0c1738] p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 dark:border-blue-300/12 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 dark:bg-[#172a61] text-blue-900 dark:text-amber-300">
              <Keyboard className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2
                id="shortcuts-modal-title"
                className="font-display text-xl font-bold text-slate-900 dark:text-amber-50"
              >
                Keyboard Shortcuts
              </h2>
              <p className="text-xs text-slate-500 dark:text-blue-200/70">
                Use Ctrl (or ⌘ Cmd on macOS) for rapid atelier controls
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="rounded-lg p-1.5 text-slate-500 dark:text-blue-200/75 hover:bg-slate-100 dark:hover:bg-[#162758] hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-5 max-h-[68vh] overflow-y-auto pr-1">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="flex flex-col gap-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-amber-300/85">
                {group.title}
              </h3>

              <div className="divide-y divide-slate-200/70 dark:divide-blue-300/10 rounded-xl border border-slate-200/80 dark:border-blue-300/12 bg-slate-50/60 dark:bg-[#081028]/70">
                {group.items.map((item) => (
                  <div
                    key={item.keys.join("+")}
                    className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
                        {item.description}
                      </p>
                      {item.context && (
                        <p className="text-[11px] text-slate-500 dark:text-blue-200/60">
                          {item.context}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((keyLabel, idx) => (
                        <span key={keyLabel} className="inline-flex items-center gap-1">
                          {idx > 0 && item.keys.length <= 2 && (
                            <span
                              aria-hidden="true"
                              className="text-[11px] text-slate-400 dark:text-blue-200/50"
                            >
                              +
                            </span>
                          )}
                          <kbd className="rounded-md border border-slate-300 dark:border-blue-300/25 bg-white dark:bg-[#13224f] px-2 py-0.5 font-mono-spec text-[11px] font-semibold text-slate-800 dark:text-amber-200 shadow-2xs">
                            {keyLabel}
                          </kbd>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-slate-200/80 dark:border-blue-300/12 pt-3.5 text-[11px] text-slate-500 dark:text-blue-200/65">
          <span>Press Ctrl + / or Esc anytime to close</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-blue-900 dark:bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 transition-colors cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
