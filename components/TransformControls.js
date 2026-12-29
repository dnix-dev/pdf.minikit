"use client";

import { useId, useRef, useState } from "react";
import { FlipAcrossIcon, FlipDownIcon, RotateLeftIcon, RotateRightIcon } from "./PreviewIcons";

const tool =
  "flex h-10 items-center justify-center rounded-lg text-ink hover:bg-surface/60 aria-pressed:bg-surface aria-pressed:shadow-sm disabled:opacity-40 disabled:hover:bg-transparent pointer-coarse:h-11";

/** How near the middle a dragged slider has to come to catch on 0, in degrees. */
const CATCH = 4;
// Where an angle is along the track: the thumb's middle stops half its width short of each end.
const at = (angle) => `calc(9px + (100% - 18px) * ${(angle + 180) / 360})`;

/**
 * Flip and rotate for one image. `angle` is in degrees, clockwise. `onPreview(angle)` shows it as it is being chosen,
 * and `onCommit()` keeps what is shown, as one step to undo. `flipped` says which way it is mirrored, `{ x, y }`.
 * A quarter turn each way (`onTurn(degrees)`) stands in the same row as the flips. `tips` gives the buttons and
 * the slider tooltips, for a mouse; a finger has no use for them.
 */
export default function TransformControls({ angle, flipped, disabled, onFlip, onPreview, onCommit, onTurn, tips = false }) {
  const id = useId();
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

  const [from, to] = angle < 0 ? [at(angle), "50%"] : ["50%", at(angle)];
  const tip = (text) => (tips ? text : undefined);
  const turn = (degrees, name, Icon) => (
    <button type="button" className={tool} aria-label={name} title={tip(name)} disabled={disabled} onClick={() => onTurn(degrees)}>
      <Icon size={18} />
    </button>
  );
  const flip = (axis, name, Icon) => (
    <button type="button" className={tool} aria-label={name} title={tip(name)} aria-pressed={flipped[axis]} disabled={disabled} onClick={() => onFlip(axis)}>
      <Icon size={18} />
    </button>
  );

  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="Rotate and flip" className="grid grid-cols-[1fr_1fr_auto_1fr_1fr] items-center gap-1 rounded-xl bg-tint p-1">
        {turn(-90, "Rotate the image left", RotateLeftIcon)}
        {turn(90, "Rotate the image right", RotateRightIcon)}
        <span aria-hidden className="h-6 w-px bg-line" />
        {flip("x", "Flip horizontally", FlipAcrossIcon)}
        {flip("y", "Flip vertically", FlipDownIcon)}
      </div>
      <div className="flex items-center gap-3">
        {/* The track, filled from the middle, where 0 is. The whole height takes the drag. */}
        <div className="relative h-9 min-w-0 flex-1 pointer-coarse:h-11">
          <span aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-well" />
          <span aria-hidden className="pointer-events-none absolute top-1/2 h-1 -translate-y-1/2 bg-accent-fg" style={{ left: from, width: `calc(${to} - ${from})` }} />
          <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-5 w-px -translate-x-1/2 -translate-y-1/2 bg-muted" />
          <input
            {...slider}
            aria-label="Angle slider"
            aria-valuetext={`${angle} degrees`}
            className="angle-slider absolute inset-x-0 top-0 w-full"
            style={{ height: "100%" }}
            title={tip("Double-click to set 0°")}
            onDoubleClick={() => {
              onPreview(0);
              // Once the page shows it.
              setTimeout(() => commit.current());
            }}
          />
        </div>
        <label className="sr-only" htmlFor={id}>
          Angle in degrees
        </label>
        <span className="flex h-9 w-12 shrink-0 items-center justify-end rounded-lg text-sm font-medium text-ink focus-within:ring-2 focus-within:ring-accent-fg pointer-coarse:h-11">
          {/* As wide as what is in it, so that the degree sign follows the number. */}
          <input id={id} {...number} style={{ width: `${Math.max(1, number.value.length)}ch` }} className="min-w-0 bg-transparent text-center tabular-nums outline-none" />
          <span aria-hidden>°</span>
        </span>
      </div>
    </div>
  );
}
