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

/**
 * The dots on the sides and corners of a box that resize it. `bind` comes from useDragResize;
 * `skip` leaves out one direction, where something else sits.
 * `frame`, when given, styles a broken line round the box that shows only when the dots do.
 * `touch`, when given, says whether the dots show on a touch screen, whatever was pressed.
 * The dots show while the box, which needs the `group` class, is hovered, or after it
 * was last pressed, until a press elsewhere.
 */
export default function ResizeHandles({ bind, skip, shown = false, touch, frame }) {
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
      {HANDLES.filter(([x, y]) => `${x},${y}` !== skip).map(([x, y, cursor]) => (
        <span
          key={`${x},${y}`}
          title="Drag to resize"
          data-resize={`${x},${y}`}
          className={`absolute z-10 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[var(--on-page)] pointer-coarse:size-5 pointer-coarse:touch-none ${visible} ${cursor}`}
          style={{ left: `${(x + 1) * 50}%`, top: `${(y + 1) * 50}%` }}
          {...bind([x, y])}
        />
      ))}
    </span>
  );
}
