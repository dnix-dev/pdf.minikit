"use client";

import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { layoutFor } from "@/lib/layout";
import { MoveIntoIcon } from "./PreviewIcons";
import Thumbnail from "./Thumbnail";

const COLUMNS = 4;
const WIDTH = 288;
const GRID_MAX = 260;
// The title and the padding round the grid.
const CHROME = 52;

/** A page's thumbnail: a copy of the one the strip has drawn, or drawn here when the strip has not got to it. */
function Picture({ sheet, fileOf, options, likes }) {
  const first = sheet[0];
  const box = useRef(null);
  const [drawn] = useState(() => {
    const made = document.querySelector(`[data-thumb="${first.id}"] button > div`);
    return made?.querySelector("img") ? made : null;
  });
  useLayoutEffect(() => {
    if (drawn) box.current.replaceChildren(drawn.cloneNode(true));
  }, [drawn]);
  return (
    <span ref={box} className="block overflow-hidden rounded-[inherit]">
      {!drawn && (
        <Thumbnail
          item={fileOf(first)}
          pageNumber={first.index + 1}
          rotation={first.rotation}
          layout={{ ...layoutFor(first, options), turn: first.orientation }}
          like={likes.get(first.id)}
          place={first.place}
          stamps={first.stamps}
          photo={first}
        />
      )}
    </span>
  );
}

/**
 * The button that moves `what`, the picked image or the page's picture, to another page, and the grid of pages it opens.
 * Keys in the grid: arrows, Home and End to go about it, Enter or Space to choose, Escape to close.
 */
export default function MoveImagePopover({ sheets, currentId, fileOf, options, likes, disabled, onMove, className, what = "image", title = `Move this ${what} to another page` }) {
  const button = useRef(null);
  const popover = useRef(null);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState(null);
  const [active, setActive] = useState(0);
  const here = sheets.findIndex((sheet) => sheet.some((page) => page.id === currentId));

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  function show() {
    setActive(here === 0 ? 1 : 0);
    setOpen(true);
  }

  // Fixed to the window, so the panel's scrolling does not clip it; above the button when there is more room there.
  useLayoutEffect(() => {
    if (!open) return setPlace(null);
    const rect = button.current.getBoundingClientRect();
    const rows = Math.ceil(sheets.length / COLUMNS);
    const wanted = Math.min(GRID_MAX, rows * 100) + CHROME;
    const below = window.innerHeight - rect.bottom - 12;
    const above = rect.top - 12;
    const up = below < wanted && above > below;
    setPlace({
      left: Math.max(8, Math.min(rect.left + rect.width / 2 - WIDTH / 2, window.innerWidth - WIDTH - 8)),
      width: WIDTH,
      grid: Math.max(96, Math.min(GRID_MAX, (up ? above : below) - CHROME)),
      ...(up ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
    });
  }, [open, sheets.length]);

  useEffect(() => {
    if (!place) return;
    const tile = popover.current.querySelector(`[data-tile="${active}"]`);
    tile?.focus({ preventScroll: true });
    tile?.scrollIntoView({ block: "nearest" });
  }, [place, active]);

  useEffect(() => {
    if (!open) return;
    const away = (event) => {
      if (button.current.contains(event.target) || popover.current?.contains(event.target)) return;
      setOpen(false);
      // Back to the button, unless the press was on something else that takes focus.
      setTimeout(() => {
        const at = document.activeElement;
        if (!at || at === document.body || at.tagName === "DIALOG") button.current?.focus();
      });
    };
    // Only a scroll that moves the button: the pages and the thumbnails scroll on their own as they are redrawn.
    const scrolled = (event) => event.target.contains?.(button.current) && close();
    document.addEventListener("pointerdown", away, true);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", scrolled, true);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", scrolled, true);
    };
  }, [open]);

  function onKeyDown(event) {
    // The preview's own keys (turn the page, close it) are not for this.
    event.stopPropagation();
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLUMNS, ArrowDown: COLUMNS }[event.key];
    if (by) {
      let next = active + by;
      // The current page cannot be chosen, so it is stepped over.
      if (next === here) next += by;
      if (next >= 0 && next < sheets.length) setActive(next);
    } else if (event.key === "Home") setActive(here === 0 ? 1 : 0);
    else if (event.key === "End") setActive(here === sheets.length - 1 ? sheets.length - 2 : sheets.length - 1);
    else if (event.key === "Escape" || event.key === "Tab") close();
    else return;
    event.preventDefault();
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className={className}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={title}
        disabled={disabled || sheets.length < 2}
        onClick={() => (open ? close() : show())}
      >
        <MoveIntoIcon size={20} />
        Move
      </button>
      {open && place && createPortal(
        <div
          ref={popover}
          role="dialog"
          aria-label={`Move ${what} to`}
          className="fixed z-[200] rounded-xl border border-line bg-surface p-3 text-ink shadow-sheet"
          style={{ left: place.left, width: place.width, top: place.top, bottom: place.bottom }}
          onKeyDown={onKeyDown}
        >
          <p aria-hidden className="mb-2 text-sm font-medium text-muted">Move {what} to</p>
          <div className="grid grid-cols-4 gap-x-3 gap-y-2 overflow-y-auto overscroll-contain p-0.5" style={{ maxHeight: place.grid }}>
            {sheets.map((sheet, i) => (
              <button
                key={sheet[0].id}
                type="button"
                data-tile={i}
                tabIndex={i === active ? 0 : -1}
                disabled={i === here}
                aria-label={`Move ${what} to page ${i + 1}`}
                className="group flex flex-col items-center gap-1 text-xs font-medium outline-none disabled:opacity-40"
                onClick={() => {
                  close();
                  onMove(sheet[0].id);
                }}
              >
                <span className="pointer-events-none block w-full rounded-md border border-control bg-well group-enabled:group-hover:bg-tint group-focus-visible:border-ink group-focus-visible:ring-2 group-focus-visible:ring-ink">
                  <Picture sheet={sheet} fileOf={fileOf} options={options} likes={likes} />
                </span>
                {i + 1}
              </button>
            ))}
          </div>
        </div>,
        // Inside the open dialog, which is above the rest of the page.
        [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body,
      )}
    </>
  );
}
