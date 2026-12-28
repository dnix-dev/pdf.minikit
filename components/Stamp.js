"use client";

import { useEffect, useState } from "react";
import { stampBox } from "@/lib/stamps";
import { guidesFor } from "@/lib/snap";
import { clearThumb, lightThumb } from "@/lib/thumbs";
import Guides from "./Guides";
import ResizeHandles from "./ResizeHandles";
import TurnButton from "./TurnButton";
import useDragResize from "./useDragResize";

/** One added image on a PDF page in the preview: drag it, resize it or remove it. */
export default function Stamp({ stamp, viewport, movable, free, inset, selected = false, onSelect, onChange, onRemove, onTransfer, onTurn }) {
  const [src, setSrc] = useState(null);
  const box = stampBox(stamp, viewport);
  const tilted = box.angle % 90 !== 0;

  useEffect(() => {
    const url = URL.createObjectURL(stamp.file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [stamp.file]);

  const bounds = { left: 0, top: 0, width: viewport.width, height: viewport.height };
  const [x, y] = inset;
  const guides = guidesFor(bounds, {
    left: x * bounds.width,
    top: y * bounds.height,
    width: (1 - 2 * x) * bounds.width,
    height: (1 - 2 * y) * bounds.height,
  });

  const { shown, hit, bind } = useDragResize({
    box,
    bounds,
    guides,
    // A tilted image keeps its shape: stretching its upright box would slant it.
    free: free && !tilted,
    enabled: () => movable,
    onStart: () => onSelect?.(stamp.id),
    onEnd(end, event) {
      // Let go over another page's thumbnail in the list: the image goes to that page, as it was.
      const thumb = onTransfer && clearThumb(event);
      // The thumbnail of its own page is no move; the image is just dropped there.
      if (thumb && onTransfer(thumb.dataset.thumb)) return;
      const [cx, cy] = viewport.convertToPdfPoint(end.left + end.width / 2, end.top + end.height / 2);
      // On a quarter-turned stamp, the width on screen is the image's height.
      const changed = [end.width / box.width, end.height / box.height];
      const [wider, taller] = tilted ? [changed[0], changed[0]] : box.angle % 180 ? [changed[1], changed[0]] : changed;
      onChange({ ...stamp, cx, cy, width: stamp.width * wider, height: stamp.height * taller });
    },
  });

  // On a picture, a press here must not also move the picture the image sits on.
  const bindHere = (handle) => {
    const own = bind(handle);
    return {
      ...own,
      onPointerDown: (event) => {
        event.stopPropagation();
        own.onPointerDown(event);
      },
      onPointerMove: (event) => {
        // Dragging the whole image, not a handle: show which thumbnail it would go to.
        if (!handle && onTransfer && event.buttons && src) {
          lightThumb(event, { src, width: inner[0], height: inner[1], angle: box.angle });
        }
        own.onPointerMove(event);
      },
    };
  };

  // The image is turned inside its box, so a quarter turn swaps its sides, and a tilted one is smaller than its box.
  const scale = shown.width / box.width;
  const inner = tilted ? box.size.map((side) => side * scale) : box.angle % 180 ? [shown.height, shown.width] : [shown.width, shown.height];

  return (
    <>
      {hit && <Guides guides={guides} hit={hit} bounds={bounds} />}
      <div
        data-stamp={stamp.id}
        className={`group absolute ${movable ? `cursor-move touch-none select-none outline-dashed ${selected ? "outline-2 outline-[color:var(--on-page)]" : "outline-1 outline-[#8d879d]"}` : ""}`}
        style={{ left: shown.left, top: shown.top, width: shown.width, height: shown.height }}
        {...bindHere()}
      >
        {src && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={stamp.file.name}
            draggable={false}
            className="absolute left-1/2 top-1/2 max-w-none"
            style={{ width: inner[0], height: inner[1], transform: `translate(-50%, -50%) rotate(${box.angle}deg) scale(${stamp.flipX ? -1 : 1}, ${stamp.flipY ? -1 : 1})` }}
          />
        )}
        {movable && (
          <>
            <button
              type="button"
              aria-label={`Remove ${stamp.file.name}`}
              className={`absolute -right-3 -top-3 z-10 flex size-6 items-center justify-center rounded-full border-2 border-white bg-[var(--on-page)] text-sm leading-none text-white focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:size-8 ${selected ? "" : "opacity-0"}`}
              // Keeps a press here from starting a drag.
              onPointerDown={(event) => event.stopPropagation()}
              onClick={onRemove}
            >
              ×
            </button>
            {/* The remove button has the top right corner. */}
            <ResizeHandles bind={bindHere} skip="1,-1" shown={selected} />
            {selected && onTurn && <TurnButton
                label={`Rotate ${stamp.file.name}`}
                onTurn={onTurn}
                // 56px is the button and its gap; the remove button takes the room over the top right.
                place={shown.top + shown.height + 56 <= bounds.height ? "below" : shown.top >= 56 ? "above" : "inside"}
              />}
          </>
        )}
      </div>
    </>
  );
}
