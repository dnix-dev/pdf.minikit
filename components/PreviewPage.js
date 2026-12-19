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
export default function PreviewPage({ page, file, meta, label, frame, width, height, scroller, marks }) {
  const box = useRef(null);
  const holder = useRef(null);
  const [near, setNear] = useState(false);
  const [state, setState] = useState("loading");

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
    <div ref={box} data-page={page.id} role="img" aria-label={label} className="flex shrink-0 items-center justify-center bg-white shadow" style={frame}>
      <div className="relative" style={{ width, height }}>
        <div ref={holder} className="size-full" />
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
