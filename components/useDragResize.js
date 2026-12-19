"use client";

import { useRef, useState } from "react";
import { snapMove, snapResize } from "@/lib/snap";

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

/**
 * Dragging and resizing a box inside `bounds`. `onEnd` gets the final box.
 * With `free`, width and height change separately. The box snaps to `guides` unless Alt
 * is held; `hit` is non-null while dragging and names the lines caught.
 * Returns the box to show and the pointer handlers for the body (false) or handle (true).
 */
export default function useDragResize({ box, bounds, guides, free, enabled, onStart, onEnd }) {
  const [drag, setDrag] = useState(null);
  const [hit, setHit] = useState(null);
  const start = useRef(null);
  // The same as `drag`, for a release that arrives before the next render.
  const draft = useRef(null);
  const { left, top, width, height } = box;

  const preview = (next, caught = null) => {
    setHit(caught);
    draft.current = next;
    setDrag(next);
  };

  function down(event, resizing) {
    onStart?.();
    if (!enabled(event) || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    start.current = { x: event.clientX, y: event.clientY, resizing };
  }

  function end(event) {
    event.stopPropagation();
    start.current = null;
    const last = draft.current;
    draft.current = null;
    if (!last) return;
    onEnd(last);
    preview(null);
  }

  function move(event) {
    const from = start.current;
    if (!from) return;
    // The handle sits inside the box, which listens too.
    event.stopPropagation();
    // The release can go missing (a menu or another window took over), and a plain
    // hover must never move or resize anything.
    if (event.buttons === 0) return end(event);
    const [dx, dy] = [event.clientX - from.x, event.clientY - from.y];
    const widest = bounds.left + bounds.width - left;
    const tallest = bounds.top + bounds.height - top;
    let next;
    if (from.resizing && free) {
      next = {
        left,
        top,
        width: clamp(width + dx, Math.min(32, widest), widest),
        height: clamp(height + dy, Math.min(32, tallest), tallest),
      };
    } else if (from.resizing) {
      // The top left corner stays put and the shape is kept.
      const most = Math.min(widest, (tallest * width) / height);
      // Whichever way the pointer went furthest decides, so straight left or up shrinks.
      const across = (dy * width) / height;
      const wide = clamp(width + (Math.abs(dx) > Math.abs(across) ? dx : across), Math.min(32, most), most);
      next = { left, top, width: wide, height: (wide * height) / width };
    } else {
      next = {
        left: clamp(left + dx, bounds.left, bounds.left + bounds.width - width),
        top: clamp(top + dy, bounds.top, bounds.top + bounds.height - height),
        width,
        height,
      };
    }
    if (event.altKey) return preview(next, {});
    const snapped = from.resizing ? snapResize(next, guides, free) : snapMove(next, guides);
    preview(snapped.box, snapped.hit);
  }

  const bind = (resizing) => ({
    onPointerDown: (event) => down(event, resizing),
    onPointerMove: move,
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
  });

  return { shown: drag ?? box, hit, bind };
}
