"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SCHEMES, applyScheme, saveScheme, storedScheme } from "@/lib/scheme";
import { announcePopup, closeWhenOtherOpens } from "@/lib/popups";
import { CheckIcon } from "./PreviewIcons";

// The accent colour: the round button at the start of the header pill (see Workspace), which opens a small panel of
// swatches, ink (the default) and seven colours. Each dot shows the accent that choosing it gives.
export default function SchemeSelect() {
  const [scheme, setScheme] = useState("ink");
  const [open, setOpen] = useState(false);
  // The colour pointed at or focused, whose name the header shows in place of the chosen one.
  const [hint, setHint] = useState(null);
  const wrap = useRef(null);
  const opener = useRef(null);
  const group = useRef(null);

  // The server cannot know the saved choice. This also restores the attribute that React's
  // development remount removes from <html>.
  useLayoutEffect(() => {
    const saved = storedScheme();
    setScheme(saved);
    applyScheme(saved);
  }, []);

  // Another popup opening closes the panel, and its opening closes the others.
  useEffect(() => closeWhenOtherOpens(wrap.current, () => setOpen(false)), []);

  // The panel closes on Esc, or on a click or tap anywhere outside it.
  useEffect(() => {
    if (!open) return;
    announcePopup(wrap.current);
    const away = (event) => !wrap.current?.contains(event.target) && setOpen(false);
    const escape = (event) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
      opener.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open]);

  // Opening puts focus on the swatch that is chosen, so the arrow keys work at once.
  useEffect(() => {
    if (open) group.current?.querySelector('[aria-checked="true"]')?.focus();
    else setHint(null);
  }, [open]);

  const choose = (value) => {
    setScheme(value);
    saveScheme(value);
    applyScheme(value);
  };

  // A radio group moves with the arrow keys, and only the chosen swatch is a tab stop.
  const onKeyDown = (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const at = SCHEMES.findIndex((item) => item.value === scheme);
    const next = SCHEMES[(at + step + SCHEMES.length) % SCHEMES.length].value;
    choose(next);
    group.current?.querySelector(`[data-scheme-choice="${next}"]`)?.focus();
  };

  const current = SCHEMES.find((item) => item.value === scheme) ?? SCHEMES[0];
  const shown = SCHEMES.find((item) => item.value === hint) ?? current;

  return (
    <div ref={wrap} className="shrink-0">
      <button
        ref={opener}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Accent colour"
        title="Accent colour"
        className="flex size-8 items-center justify-center rounded-full hover:bg-[color-mix(in_oklab,var(--accent)_6%,transparent)] pointer-coarse:min-[900px]:size-11 phone:-mx-1 phone:size-10"
        onClick={() => setOpen((on) => !on)}
      >
        <span aria-hidden style={{ background: `var(--dot-${current.value})`, boxShadow: "0 0 0 3px color-mix(in oklab, var(--accent) 18%, transparent)" }} className="size-[14px] rounded-full" />
      </button>
      {open && (
        <div role="dialog" aria-label="Accent colour" className="absolute right-0 top-[calc(100%+8px)] w-[216px] rounded-[12px] bg-surface p-[14px] shadow-sheet">
          <div className="mb-2.5 flex items-baseline justify-between gap-2">
            <p className="font-display text-[15px] font-bold text-ink">Accent</p>
            <p aria-hidden className="text-xs text-muted">
              {shown.label}
            </p>
          </div>
          <div
            ref={group}
            role="radiogroup"
            aria-label="Accent colour"
            onKeyDown={onKeyDown}
            onMouseLeave={() => setHint(null)}
            className="grid grid-cols-4 justify-items-center gap-y-1"
          >
            {SCHEMES.map(({ value, label }) => {
              const on = scheme === value;
              const dot = `var(--dot-${value})`;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={label}
                  tabIndex={on ? 0 : -1}
                  data-scheme-choice={value}
                  className="flex size-9 items-center justify-center rounded-full phone:size-10"
                  onClick={() => choose(value)}
                  onMouseEnter={() => setHint(value)}
                  onFocus={() => setHint(value)}
                  onBlur={() => setHint(null)}
                >
                  {/* The chosen one has a 2px ring of its own colour, with a 2px gap. */}
                  <span
                    aria-hidden
                    style={{ background: dot, boxShadow: on ? `0 0 0 2px var(--surface), 0 0 0 4px ${dot}` : undefined }}
                    className="flex size-[26px] items-center justify-center rounded-full text-white dark:text-[#1f1d27]"
                  >
                    {on && <CheckIcon size={14} />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
