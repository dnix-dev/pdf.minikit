"use client";

import { useEffect, useRef, useState } from "react";
import { drawImage, MAX_SIDE } from "@/lib/image";

/** Draws a page `width` CSS pixels wide, sharp for the screen's pixel density. */
function draw(file, meta, rotation, width, height) {
  const density = window.devicePixelRatio || 1;
  const limit = Math.min(MAX_SIDE, Math.ceil(Math.max(width, height) * density));
  if (file.kind === "image") {
    const image = drawImage(file.file, rotation, limit);
    return { done: image, cancel: () => {} };
  }
  const turned = (meta.page.rotate + rotation) % 360;
  const natural = meta.page.getViewport({ scale: 1, rotation: turned });
  const scale = limit / Math.max(natural.width, natural.height);
  const viewport = meta.page.getViewport({ scale, rotation: turned });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const task = meta.page.render({ canvas, viewport });
  return { done: task.promise.then(() => canvas), cancel: () => task.cancel() };
}

const release = (canvas) => {
  if (canvas) canvas.width = canvas.height = 0;
};

/** One page of the scrolling preview. It is only drawn while near the visible area. */
export default function PreviewPage({
  page, file, meta, label, frame, width, height, left, top, movable, touchMoving, onPlace, scroller, marks,
}) {
  const box = useRef(null);
  const holder = useRef(null);
  const [near, setNear] = useState(false);
  const [state, setState] = useState("loading");
  // Where the image is while it is being dragged or resized.
  const [drag, setDrag] = useState(null);
  const start = useRef(null);
  const shown = drag ?? { left, top, width, height };

  const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

  function grab(event, resizing) {
    if (!movable || event.button !== 0 || (event.pointerType === "touch" && !touchMoving)) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    start.current = { x: event.clientX, y: event.clientY, resizing };
  }

  function move(event) {
    const from = start.current;
    if (!from) return;
    const [dx, dy] = [event.clientX - from.x, event.clientY - from.y];
    if (from.resizing) {
      // The top left corner stays put and the shape is kept.
      const most = Math.min(frame.width - left, ((frame.height - top) * width) / height);
      const wide = clamp(width + Math.max(dx, (dy * width) / height), Math.min(32, most), most);
      setDrag({ left, top, width: wide, height: (wide * height) / width });
    } else {
      setDrag({
        left: clamp(left + dx, 0, frame.width - width),
        top: clamp(top + dy, 0, frame.height - height),
        width,
        height,
      });
    }
  }

  function drop() {
    start.current = null;
    if (!drag) return;
    // Saved as fractions, so it holds at any zoom and page size.
    onPlace(page.id, {
      cx: (drag.left + drag.width / 2) / frame.width,
      cy: (drag.top + drag.height / 2) / frame.height,
      scale: (page.place?.scale ?? 1) * (drag.width / width),
    });
    setDrag(null);
  }

  const dragging = { onPointerMove: move, onPointerUp: drop, onPointerCancel: drop };

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root: scroller.current,
      rootMargin: "100% 0px",
    });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [scroller]);

  useEffect(() => {
    if (!near) {
      // Frees the memory of pages that were scrolled away.
      release(holder.current.firstChild);
      holder.current.replaceChildren();
      setState("loading");
      return;
    }
    let cancelled = false;
    let drawing;
    async function render() {
      drawing = draw(file, meta, page.rotation, width, height);
      const canvas = await drawing.done;
      if (cancelled) return release(canvas);
      // The old canvas stays up until now, so zooming and rotating do not flash.
      canvas.className = "block size-full";
      const old = holder.current.firstChild;
      holder.current.replaceChildren(canvas);
      release(old);
      setState("ready");
    }
    render().catch(() => !cancelled && setState("failed"));
    return () => {
      cancelled = true;
      drawing?.cancel();
    };
  }, [near, file, meta, page.rotation, width, height]);

  // Search results are stored in PDF coordinates, so they follow rotation and zoom.
  let highlights = [];
  if (marks.length > 0) {
    const viewport = meta.page.getViewport({ scale: 1, rotation: (meta.page.rotate + page.rotation) % 360 });
    highlights = marks.flatMap(({ boxes, active, key }) =>
      boxes.map((rect, i) => {
        const [x1, y1] = viewport.convertToViewportPoint(rect[0], rect[1]);
        const [x2, y2] = viewport.convertToViewportPoint(rect[2], rect[3]);
        return {
          key: `${key}-${i}`,
          active,
          style: {
            left: `${(Math.min(x1, x2) / viewport.width) * 100}%`,
            top: `${(Math.min(y1, y2) / viewport.height) * 100}%`,
            width: `${(Math.abs(x2 - x1) / viewport.width) * 100}%`,
            height: `${(Math.abs(y2 - y1) / viewport.height) * 100}%`,
          },
        };
      }),
    );
  }

  return (
    <div ref={box} data-page={page.id} role="img" aria-label={label} className="relative shrink-0 bg-white shadow" style={frame}>
      <div
        className={`absolute ${movable ? "cursor-move select-none outline-1 outline-dashed outline-stone-400" : ""} ${movable && touchMoving ? "touch-none" : ""}`}
        style={shown}
        onPointerDown={(event) => grab(event, false)}
        {...dragging}
      >
        <div ref={holder} className="size-full" />
        {movable && (
          <span
            title="Drag to resize"
            className="absolute -bottom-2 -right-2 size-4 cursor-nwse-resize rounded-full border-2 border-white bg-stone-900 pointer-coarse:size-6 pointer-coarse:touch-none"
            onPointerDown={(event) => grab(event, true)}
            {...dragging}
          />
        )}
        {highlights.map((mark) => (
          <span
            key={mark.key}
            data-mark={mark.active ? "active" : "match"}
            className={`absolute mix-blend-multiply ${mark.active ? "bg-orange-400" : "bg-yellow-200"}`}
            style={mark.style}
          />
        ))}
        {state !== "ready" && (
          <span className="absolute inset-0 flex items-center justify-center text-sm text-stone-500">
            {state === "failed" ? "No preview" : "Loading…"}
          </span>
        )}
      </div>
    </div>
  );
}
