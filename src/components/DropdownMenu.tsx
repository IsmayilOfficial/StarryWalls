import { ReactNode, useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

interface DropdownMenuProps {
  label: string;
  icon?: ReactNode;
  badgeCount?: number;
  align?: "left" | "right";
  menuWidthClass?: string;
  triggerVariant?: "secondary" | "primary";
  ariaLabel?: string;
  children: (close: () => void) => ReactNode;
}

export function DropdownMenu({
  label,
  icon,
  badgeCount,
  align = "right",
  menuWidthClass = "w-64",
  triggerVariant = "secondary",
  ariaLabel,
  children,
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const hasActiveBadge = typeof badgeCount === "number" && badgeCount > 0;

  return (
    <div ref={containerRef} className="relative inline-block shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel ?? label}
        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
          triggerVariant === "primary"
            ? "border-transparent bg-blue-900 dark:bg-amber-400 text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300"
            : open || hasActiveBadge
              ? "border-blue-800 dark:border-amber-400 bg-blue-50 dark:bg-[#172a61] text-blue-950 dark:text-amber-200"
              : "border-slate-200 dark:border-blue-300/20 bg-white dark:bg-[#111f48] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#17295e]"
        }`}
      >
        {icon}
        <span>
          {label}
          {hasActiveBadge ? ` (${badgeCount})` : ""}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 opacity-75 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute top-full z-40 mt-2 ${menuWidthClass} ${
            align === "left" ? "left-0" : "right-0"
          } rounded-xl border border-slate-200 dark:border-blue-300/20 bg-white/98 dark:bg-[#0c1738]/98 p-1.5 shadow-xl backdrop-blur-md`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
