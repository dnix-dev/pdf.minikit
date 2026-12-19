"use client";

import { useEffect, useRef, useState } from "react";

// A press on any of these keeps its own meaning, such as dragging a page to move it.
const OWN = "[data-tile], button, a, input, select, textarea, label, dialog, aside, [role=alert], [role=status]";
const EDGE = 40;

/**
 * Finder-style selection: dragging from empty space draws a box, and `onSelect` gets the
 * ids of the `[data-tile]` elements it touches. With Ctrl, Cmd or Shift the box flips
 * what was already selected. A click on empty space clears. Mouse only, so that a finger
 * still scrolls. Returns the box in document coordinates, or null.
 */
export default function useMarquee({ enabled, selected, onSelect }) {
  const [box, setBox] = useState(null);
  const latest = useRef({ selected, onSelect });
  useEffect(() => {
    latest.current = { selected, onSelect };
  });

  useEffect(() => {
    if (!enabled) return;
    let stop = null;

    function down(event) {
      if (event.pointerType !== "mouse" || event.button !== 0 || event.target.closest(OWN)) return;
      const root = document.documentElement;
      // The window's scrollbar.
      if (event.clientX >= root.clientWidth || event.clientY >= root.clientHeight) return;
      // Stops the browser from highlighting text instead.
      event.preventDefault();
      document.activeElement?.blur?.();

      const from = { x: event.pageX, y: event.pageY };
      const limit = { x: root.scrollWidth, y: root.scrollHeight };
      const base = event.ctrlKey || event.metaKey || event.shiftKey ? latest.current.selected : null;
      let at = { x: event.clientX, y: event.clientY };
      let dragging = false;
      let frame = 0;

      function update() {
        const x = Math.min(Math.max(at.x + window.scrollX, 0), limit.x);
        const y = Math.min(Math.max(at.y + window.scrollY, 0), limit.y);
        dragging ||= Math.hypot(x - from.x, y - from.y) > 4;
        if (!dragging) return;
        const next = { left: Math.min(from.x, x), top: Math.min(from.y, y), width: Math.abs(x - from.x), height: Math.abs(y - from.y) };
        setBox(next);
        const ids = new Set(base);
        for (const tile of document.querySelectorAll("[data-tile]")) {
          const r = tile.getBoundingClientRect();
          const left = r.left + window.scrollX;
          const top = r.top + window.scrollY;
          if (left > next.left + next.width || left + r.width < next.left) continue;
          if (top > next.top + next.height || top + r.height < next.top) continue;
          // A shared page's thumbnail stands for all the images on it.
          for (const id of tile.dataset.tile.split(" ")) if (!ids.delete(id)) ids.add(id);
        }
        latest.current.onSelect(ids);
      }

      // Holding the pointer at the top or bottom scrolls, so the box can reach further.
      function scroll() {
        const by = at.y < EDGE ? at.y - EDGE : Math.max(at.y - (window.innerHeight - EDGE), 0);
        if (dragging && by) {
          window.scrollBy(0, by / 3);
          update();
        }
        frame = requestAnimationFrame(scroll);
      }

      function move(moved) {
        // The button was let go somewhere that never reported it.
        if (moved.buttons === 0) return end();
        at = { x: moved.clientX, y: moved.clientY };
        update();
      }

      function end() {
        cancelAnimationFrame(frame);
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", end);
        stop = null;
        setBox(null);
      }

      function up() {
        if (!dragging && !base) latest.current.onSelect(new Set());
        end();
      }

      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", end);
      frame = requestAnimationFrame(scroll);
      stop = end;
    }

    window.addEventListener("pointerdown", down);
    return () => {
      window.removeEventListener("pointerdown", down);
      stop?.();
    };
  }, [enabled]);

  return box;
}
