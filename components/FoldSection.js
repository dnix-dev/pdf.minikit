"use client";

import { useState } from "react";

/**
 * A foldable section of the side panel. On a wide screen the sections keep their order, a folded one
 * is just its heading, and the open ones share the height that is left, each scrolling inside itself. One is never
 * taller than what is in it, so what it does not need goes to the others. Open ones
 * keep a least height, and the panel scrolls when that is more than it has.
 */
export const SECTION =
  "border-b border-line min-[900px]:shrink-0 min-[900px]:open:min-h-28 min-[900px]:open:flex-1 min-[900px]:open:max-h-max min-[900px]:open:overflow-y-auto";

/** A section's heading, with its caret. It stays at the top of the section while the rest of it scrolls. */
export const SUMMARY =
  "cursor-pointer font-display text-base font-bold pointer-coarse:min-h-11 pointer-coarse:leading-[2.75rem] px-4 pb-3 pt-4 min-[900px]:sticky min-[900px]:top-0 min-[900px]:z-10 min-[900px]:bg-surface";

const KEY = "minikit-sections";

function stored() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

/**
 * Whether the section called `name` is open, kept in this browser, so that it is the same after a reload.
 * `fallback` is for a section that was never opened or folded. Storage can be turned off: it is then
 * only kept until the page is closed.
 */
export function useOpen(name, fallback) {
  const [open, setOpen] = useState(() => stored()[name] ?? fallback);
  const set = (next) => {
    setOpen(next);
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...stored(), [name]: next }));
    } catch {
      // Only until the page is closed.
    }
  };
  return [open, set];
}

/**
 * A `<details>` that the page holds open or shut, so that its state can be kept. `state`, a
 * `[open, setOpen]` pair, is for a parent that opens the section itself.
 */
export default function FoldSection({ name, title, defaultOpen = false, state, pinned = false, className = "", children }) {
  const own = useOpen(name, defaultOpen);
  const [open, setOpen] = state ?? own;
  // The heading stays put above a part of its own that scrolls, so that nothing ever passes behind it.
  if (pinned)
    return (
      <div className={`border-b border-line min-[900px]:flex min-[900px]:shrink-0 min-[900px]:flex-col ${open ? `min-[900px]:min-h-28 min-[900px]:flex-1 ${className}` : ""}`}>
        <button type="button" aria-expanded={open} className="w-full shrink-0 cursor-pointer bg-surface px-4 pb-3 pt-4 text-left font-display text-base font-bold pointer-coarse:min-h-11 pointer-coarse:leading-[2.75rem]" onClick={() => setOpen(!open)}>
          {/* The same marker the other headings' summaries draw. */}
          <span className="list-item list-inside" style={{ listStyleType: open ? "disclosure-open" : "disclosure-closed" }}>
            {title}
          </span>
        </button>
        {open && <div className="min-[900px]:min-h-0 min-[900px]:flex-1 min-[900px]:overflow-y-auto">{children}</div>}
      </div>
    );
  return (
    <details open={open} className={`${SECTION} ${className}`}>
      <summary
        className={SUMMARY}
        onClick={(event) => {
          event.preventDefault();
          setOpen(!open);
        }}
      >
        {title}
      </summary>
      {children}
    </details>
  );
}
