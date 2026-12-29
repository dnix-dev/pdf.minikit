"use client";

import { useEffect, useRef, useState } from "react";

// Each is a direction, -1, 0 or 1 across and down. Corners come last, to sit above the sides.
const HANDLES = [
  [0, -1, "cursor-ns-resize"],
  [0, 1, "cursor-ns-resize"],
  [-1, 0, "cursor-ew-resize"],
  [1, 0, "cursor-ew-resize"],
  [-1, -1, "cursor-nwse-resize"],
  [1, -1, "cursor-nesw-resize"],
  [-1, 1, "cursor-nesw-resize"],
  [1, 1, "cursor-nwse-resize"],
];

// A finger gets 40px round each dot, mostly outside the box, so that a small picture can still be taken hold of.
// Listed for left, middle and right, then top, middle and bottom.
const REACH_X = ["pointer-coarse:after:-left-6 pointer-coarse:after:right-0", "pointer-coarse:after:-inset-x-3", "pointer-coarse:after:left-0 pointer-coarse:after:-right-6"];
const REACH_Y = ["pointer-coarse:after:-top-6 pointer-coarse:after:bottom-0", "pointer-coarse:after:-inset-y-3", "pointer-coarse:after:top-0 pointer-coarse:after:-bottom-6"];

/**
 * The dots on the sides and corners of a box that resize it. `bind` comes from useDragResize;
 * `skip` leaves out one direction, where something else sits.
 * `onRemove`, when given, puts a remove button in the top right corner, in place of that dot.
 * `frame`, when given, styles a broken line round the box that shows only when the dots do.
 * `touch`, when given, says whether the dots show on a touch screen, whatever was pressed.
 * The dots show while the box, which needs the `group` class, is hovered, or after it
 * was last pressed, until a press elsewhere.
 */
export default function ResizeHandles({ bind, skip, shown = false, touch, frame, onRemove, removeLabel }) {
  const holder = useRef(null);
  const [active, setActive] = useState(false);
  useEffect(() => {
    // Captured, because a press on the box stops before it reaches the document.
    const press = (event) => setActive(holder.current.parentElement.contains(event.target));
    document.addEventListener("pointerdown", press, true);
    return () => document.removeEventListener("pointerdown", press, true);
  }, []);

  // The dots, and the broken line round the box, show and hide together.
  const visible = `${active || shown ? "" : "invisible group-hover:visible"} ${touch === undefined ? "" : touch ? "pointer-coarse:!visible" : "pointer-coarse:!invisible"}`;

  return (
    <span ref={holder} className="contents">
      {frame && <span aria-hidden="true" className={`pointer-events-none absolute inset-0 outline-dashed ${frame} ${visible}`} />}
      {onRemove && (
        <button
          type="button"
          aria-label={removeLabel}
          className={`absolute -right-3 -top-3 z-10 flex size-6 items-center justify-center rounded-full border-2 border-white bg-[var(--on-page)] text-sm leading-none text-white focus-visible:opacity-100 pointer-coarse:size-8 ${
            // Faded, not hidden, so that the keyboard can reach it. On a touch screen it is gone until the picture is tapped.
            active || shown ? "" : "opacity-0 group-hover:opacity-100"
          } ${touch === undefined ? "" : touch ? "pointer-coarse:!opacity-100" : "pointer-coarse:!invisible"}`}
          // Keeps a press here from starting a drag, or picking the picture.
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            onRemove();
          }}
        >
          ×
        </button>
      )}
      {HANDLES.filter(([x, y]) => `${x},${y}` !== skip && !(onRemove && x === 1 && y === -1)).map(([x, y, cursor]) => (
        <span
          key={`${x},${y}`}
          title="Drag to resize"
          data-resize={`${x},${y}`}
          className={`absolute z-10 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[var(--on-page)] pointer-coarse:size-5 pointer-coarse:touch-none pointer-coarse:after:absolute pointer-coarse:after:content-[''] ${REACH_X[x + 1]} ${REACH_Y[y + 1]} ${visible} ${cursor}`}
          style={{ left: `${(x + 1) * 50}%`, top: `${(y + 1) * 50}%` }}
          {...bind([x, y])}
        />
      ))}
    </span>
  );
}
