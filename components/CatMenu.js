"use client";

import { useEffect, useRef, useState } from "react";
import { announcePopup, closeWhenOtherOpens } from "@/lib/popups";
import useKeepInWindow from "./useKeepInWindow";
import { CatIcon, CloseIcon, MoonIcon, PauseIcon, PlayIcon, SnowflakeIcon, SunIcon } from "./PreviewIcons";

/**
 * The cat icon in the header: pointing at it or clicking it opens a small menu for the cat. Pause or resume it, let it sleep for a while, hibernate it (asleep until you wake it),
 * wake it, take it away or bring it back. `up`: the menu opens above the icon (for the foot of the page). `mode` is "on", "hibernating" or "removed"; `locked` is true for a moment after the cat has been taken away or brought back.
 */
/** What the icon says when it is pointed at (it opens the menu a moment later). */
const TIPS = {
  awake: "Cat options: pause, sleep, hibernate or remove",
  paused: "Cat is paused: open the menu to let it move again",
  hibernating: "Cat is hibernating: open the menu to wake it",
  removed: "Cat is removed: open the menu to show it again",
};

export default function CatMenu({ up = false, className = "", mode, paused, locked, onPause, onNap, onHibernate, onWake, onRemove, onShow }) {
  const [open, setOpen] = useState(false);
  const pinned = useRef(false);
  const box = useRef(null);
  const button = useRef(null);
  const menu = useRef(null);
  useKeepInWindow(menu, open);
  const closing = useRef(0);
  const opening = useRef(0);

  const close = (focus = false) => {
    clearTimeout(closing.current);
    clearTimeout(opening.current);
    pinned.current = false;
    setOpen(false);
    if (focus) button.current?.focus();
  };

  useEffect(() => closeWhenOtherOpens(box.current, () => close()), []);   // another popup opening closes it
  useEffect(() => {
    if (!open) return undefined;
    announcePopup(box.current);   // and its opening closes the others
    window.dispatchEvent(new Event("hide-tooltips"));   // the menu takes the tooltip's place
    const away = (e) => {
      if (!box.current?.contains(e.target)) close();
    };
    window.addEventListener("pointerdown", away);
    return () => window.removeEventListener("pointerdown", away);
  }, [open]);
  useEffect(() => () => {
    clearTimeout(closing.current);
    clearTimeout(opening.current);
  }, []);

  const items = [];
  if (mode === "on") {
    items.push({ key: "pause", icon: paused ? <PlayIcon size={16} /> : <PauseIcon size={16} />, label: paused ? "Let it move again" : "Pause", note: paused ? "" : "Freezes where it is", run: onPause });
    items.push({ key: "nap", icon: <MoonIcon size={16} />, label: "Let it sleep", note: "A nap, then back to its routine", run: onNap });
    items.push({ key: "hibernate", icon: <SnowflakeIcon size={16} />, label: "Hibernate", note: "Asleep until you wake it", run: onHibernate });
  }
  if (mode === "hibernating") {
    items.push({ key: "wake", icon: <SunIcon size={16} />, label: "Wake up", note: "Then its routine, sleep last", run: onWake });
  }
  if (mode === "removed") items.push({ key: "show", icon: <CatIcon size={16} />, label: "Show cat", note: locked ? "Wait a moment" : "", run: onShow, disabled: locked });
  else items.push({ key: "remove", icon: <CloseIcon size={16} />, label: "Remove cat", note: locked ? "Wait a moment" : "", run: onRemove, disabled: locked });

  const state = mode === "removed" ? "removed" : mode === "hibernating" ? "hibernating" : paused ? "paused" : "awake";
  const focusItem = (step) => {
    const all = [...box.current.querySelectorAll('[role="menuitem"]:not([disabled])')];
    if (!all.length) return;
    const at = all.indexOf(document.activeElement);
    all[(at + step + all.length) % all.length].focus();
  };

  return (
    <div
      ref={box}
      className={`relative ${className}`}
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse") return;
        clearTimeout(closing.current);
        opening.current = setTimeout(() => setOpen(true), 650);   /* after the tooltip has had its moment */
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "mouse") return;
        clearTimeout(opening.current);
        if (!pinned.current) closing.current = setTimeout(() => setOpen(false), 250);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.preventDefault();
          close(true);
        } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          if (!open) {
            pinned.current = true;
            setOpen(true);
            setTimeout(() => focusItem(e.key === "ArrowDown" ? 0 : -1), 0);
          } else focusItem(e.key === "ArrowDown" ? 1 : -1);
        }
      }}
    >
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Cat (${state})`}
        data-tip={open ? undefined : TIPS[state]}
        onClick={() => {
          if (open && pinned.current) close();
          else {
            clearTimeout(closing.current);
            pinned.current = true;
            setOpen(true);
          }
        }}
        className={`inline-flex size-7 items-center justify-center rounded border border-control bg-page hover:bg-tint hover:text-ink pointer-coarse:size-11 ${
          mode === "removed" ? "text-muted opacity-70" : "text-ink"
        } ${open ? "bg-tint" : ""}`}
      >
        <CatIcon size={19} state={state} />
      </button>
      {open && (
        <div ref={menu} role="menu" aria-label="Cat" className={`absolute right-0 z-50 w-60 max-w-[calc(100vw-1.5rem)] rounded-lg border border-line bg-surface p-1 shadow-sheet ${up ? "bottom-full mb-2" : "top-full mt-2"}`}>
          {items.map(({ key, icon, label, note, run, disabled }) => (
            <button
              key={key}
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => {
                run();
                if (key !== "pause") close(true);
              }}
              className="flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left text-sm hover:bg-tint focus-visible:bg-tint disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
            >
              <span className="shrink-0 text-muted">{icon}</span>
              <span className="min-w-0">
                <span className="block font-medium">{label}</span>
                {note && <span className="block truncate text-xs text-muted">{note}</span>}
              </span>
            </button>
          ))}
          {/* Last in the order of the keys, but drawn half over the top corner, so the items are all the menu's own */}
          <button
            type="button"
            role="menuitem"
            aria-label="Close"
            title="Close"
            data-popup-close
            onClick={() => close(true)}
            className="absolute -right-2.5 -top-2.5 inline-flex size-6 items-center justify-center rounded-full border border-line bg-surface text-muted shadow-sheet hover:bg-tint hover:text-ink pointer-coarse:-right-3 pointer-coarse:-top-3 pointer-coarse:size-9"
          >
            <CloseIcon size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
