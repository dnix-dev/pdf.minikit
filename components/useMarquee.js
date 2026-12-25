"use client";

import { useEffect, useRef, useState } from "react";

// A press on any of these keeps its own meaning, such as dragging a page to move it.
const OWN = "[data-tile], button, a, input, select, textarea, label, dialog, aside, [role=alert], [role=status], [data-cat-hit], [data-cat-wheel]";
const EDGE = 40;

/**
 * Finder-style selection: dragging from empty space draws a box, and `onSelect` gets the
 * ids of the `[data-tile]` elements it touches. With Ctrl, Cmd or Shift the box flips
 * what was already selected. A click on empty space does nothing. Mouse only, so that a finger
 * still scrolls. Returns the box in document coordinates, or null.
 * `scroller` is a ref to the element the pages scroll in, when they do not scroll the window.
 */
export default function useMarquee({ enabled, selected, onSelect, scroller }) {
  const [box, setBox] = useState(null);
  const latest = useRef({ selected, onSelect });
  useEffect(() => {
    latest.current = { selected, onSelect, scroller };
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
      // Where the pages inside the scroller were, so the box stays fixed to them as they scroll.
      const inner = () => {
        const area = latest.current.scroller?.current;
        return area && area.scrollHeight > area.clientHeight ? area : null;
      };
      const startScroll = inner()?.scrollTop ?? 0;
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
        const fromY = from.y - ((inner()?.scrollTop ?? 0) - startScroll);
        const next = { left: Math.min(from.x, x), top: Math.min(fromY, y), width: Math.abs(x - from.x), height: Math.abs(y - fromY) };
        // Drawn only over the scroller, though the pages out of sight are still counted.
        const area = inner();
        if (area) {
          const r = area.getBoundingClientRect();
          const [top, bottom] = [Math.max(next.top, r.top + window.scrollY), Math.min(next.top + next.height, r.bottom + window.scrollY)];
          setBox({ ...next, top, height: Math.max(0, bottom - top) });
        } else setBox(next);
        const ids = new Set(base);
        for (const tile of document.querySelectorAll("[data-tile]")) {
          const r = tile.getBoundingClientRect();
          const left = r.left + window.scrollX;
          const top = r.top + window.scrollY;
          if (left > next.left + next.width || left + r.width < next.left) continue;
          if (top > next.top + next.height || top + r.height < next.top) continue;
          for (const id of tile.dataset.tile.split(" ")) if (!ids.delete(id)) ids.add(id);
        }
        latest.current.onSelect(ids);
      }

      // Holding the pointer at the top or bottom scrolls, so the box can reach further.
      function scroll() {
        const area = inner();
        const r = area ? area.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
        const by = at.y < r.top + EDGE ? at.y - (r.top + EDGE) : Math.max(at.y - (r.bottom - EDGE), 0);
        if (dragging && by) {
          if (area) area.scrollBy(0, by / 3);
          else window.scrollBy(0, by / 3);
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

      // A plain click on empty space leaves the selection as it is: pages are picked by clicking them, by Select all or by dragging a box
      function up() {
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
