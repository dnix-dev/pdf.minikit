"use client";

import { useId, useRef, useState } from "react";
import { FlipAcrossIcon, FlipDownIcon, RotateRightIcon } from "./PreviewIcons";

export const toolTile =
  "flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium text-ink hover:bg-surface/60 aria-expanded:bg-surface aria-expanded:shadow-sm disabled:opacity-40 disabled:hover:bg-transparent pointer-coarse:min-h-14";
const tool =
  "flex h-10 items-center justify-center rounded-lg text-ink hover:bg-surface/60 aria-pressed:bg-surface aria-pressed:shadow-sm disabled:opacity-40 disabled:hover:bg-transparent pointer-coarse:h-11";

/** How near the middle a dragged slider has to come to catch on 0, in degrees. */
const CATCH = 4;
// Where an angle is along the track: the thumb's middle stops half its width short of each end.
const at = (angle) => `calc(9px + (100% - 18px) * ${(angle + 180) / 360})`;

/**
 * Flip and rotate for one image. `angle` is in degrees, clockwise. `onPreview(angle)` shows it as it is being chosen,
 * and `onCommit()` keeps what is shown, as one step to undo. `flipped` says which way it is mirrored, `{ x, y }`.
 * With `panel`, it is laid out for the side panel: the two flips as one bar, and the angle always shown.
 */
export default function TransformControls({ angle, flipped, disabled, onFlip, onPreview, onCommit, panel = false, children }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  // What is being typed, which need not be a number yet.
  const [typed, setTyped] = useState(null);
  // A dragged slider catches on 0; the arrow keys step through it.
  const dragging = useRef(false);
  const commit = useRef(onCommit);
  commit.current = onCommit;
  const done = () => {
    dragging.current = false;
    setTyped(null);
    onCommit();
  };

  const slider = {
    type: "range",
    min: -180,
    max: 180,
    step: 1,
    value: angle,
    disabled,
    onPointerDown: () => (dragging.current = true),
    onChange: (event) => {
      const next = Number(event.target.value);
      onPreview(dragging.current && Math.abs(next) <= CATCH ? 0 : next);
    },
    onPointerUp: done,
    onKeyUp: done,
    onBlur: done,
  };
  const number = {
    type: "text",
    inputMode: "text",
    value: typed ?? String(angle),
    disabled,
    onChange: (event) => {
      const text = event.target.value.replace(/[^\d-]/g, "").slice(0, 4);
      setTyped(text);
      if (/^-?\d+$/.test(text) && Math.abs(Number(text)) <= 360) onPreview(Number(text));
    },
    onKeyDown: (event) => event.key === "Enter" && done(),
    onBlur: done,
  };

  if (panel) {
    const [from, to] = angle < 0 ? [at(angle), "50%"] : ["50%", at(angle)];
    return (
      <div className="mt-3 flex flex-col gap-3">
        <div role="group" aria-label="Flip" className="grid grid-cols-2 gap-1 rounded-xl bg-tint p-1">
          <button type="button" className={tool} aria-label="Flip horizontally" title="Flip horizontally" aria-pressed={flipped.x} disabled={disabled} onClick={() => onFlip("x")}>
            <FlipAcrossIcon size={18} />
          </button>
          <button type="button" className={tool} aria-label="Flip vertically" title="Flip vertically" aria-pressed={flipped.y} disabled={disabled} onClick={() => onFlip("y")}>
            <FlipDownIcon size={18} />
          </button>
        </div>
        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={id} className="text-sm text-muted">
              Angle
            </label>
            <span className="flex h-9 w-[5rem] shrink-0 items-center justify-center rounded-lg bg-tint text-sm font-medium text-ink focus-within:ring-2 focus-within:ring-accent-fg">
              <input
                id={id}
                {...number}
                // As wide as what is in it, so that the degree sign follows the number.
                style={{ width: `${Math.max(1, number.value.length)}ch` }}
                className="min-w-0 bg-transparent text-center tabular-nums outline-none"
              />
              <span aria-hidden>°</span>
            </span>
          </div>
          <div className="relative mt-2 h-5">
            <span aria-hidden className="pointer-events-none absolute inset-x-0 top-2 h-1 rounded-full bg-well" />
            <span aria-hidden className="pointer-events-none absolute top-2 h-1 bg-accent-fg" style={{ left: from, width: `calc(${to} - ${from})` }} />
            <span aria-hidden className="pointer-events-none absolute left-1/2 top-0 h-5 w-px -translate-x-1/2 bg-muted" />
            <input
              {...slider}
              aria-label="Angle slider"
              aria-valuetext={`${angle} degrees`}
              className="angle-slider absolute inset-0 w-full"
              title="Double-click to set 0°"
              onDoubleClick={() => {
                onPreview(0);
                // Once the page shows it.
                setTimeout(() => commit.current());
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-3">
      <div role="group" aria-label="Image tools" className="grid grid-cols-5 gap-0.5 rounded-xl bg-tint p-1">
        <button type="button" className={toolTile} aria-label="Flip horizontally" disabled={disabled} onClick={() => onFlip("x")}>
          <FlipAcrossIcon size={18} />
          Flip H
        </button>
        <button type="button" className={toolTile} aria-label="Flip vertically" disabled={disabled} onClick={() => onFlip("y")}>
          <FlipDownIcon size={18} />
          Flip V
        </button>
        <button type="button" className={toolTile} aria-expanded={open} disabled={disabled} onClick={() => setOpen(!open)}>
          <RotateRightIcon size={18} />
          Rotate
        </button>
        {children}
      </div>
      {open && (
        <div className="mt-2 flex items-center gap-2">
          <input {...slider} aria-label="Angle" className="min-w-0 flex-1 accent-accent pointer-coarse:h-11" />
          <label className="flex h-10 w-[4.5rem] shrink-0 items-center rounded-lg bg-tint pr-2 text-sm text-ink focus-within:ring-2 focus-within:ring-accent-fg">
            <input {...number} aria-label="Angle in degrees" className="w-full min-w-0 bg-transparent pr-0.5 text-right text-base outline-none lg:text-sm" />
            <span aria-hidden>°</span>
          </label>
        </div>
      )}
    </div>
  );
}
