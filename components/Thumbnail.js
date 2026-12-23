"use client";

import { useEffect, useRef, useState } from "react";
import { sheetFor } from "@/lib/layout";
import { paintStamps } from "@/lib/stamps";

const WIDTH = 160;

/** A page's shape in words, for the picture's description. */
function orientationOf(width, height) {
  return width > height ? "landscape" : width < height ? "portrait" : "square";
}

/** Renders one page, only once it scrolls into view. */
export default function Thumbnail({ item, pageNumber, rotation = 0, layout, like, place, stamps }) {
  const holder = useRef(null);
  const [src, setSrc] = useState(null);
  const [failed, setFailed] = useState(false);
  const [natural, setNatural] = useState(null);

  useEffect(() => {
    let cancelled = false;
    let url;

    async function render() {
      if (item.kind === "image") {
        url = URL.createObjectURL(item.file);
        setSrc(url);
        return;
      }
      const page = await item.rendered.getPage(pageNumber);
      const scale = WIDTH / page.getViewport({ scale: 1 }).width;
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      // Whole pixels only: a partly painted last row would show as a pale line.
      canvas.width = Math.floor(viewport.width + 0.001);
      canvas.height = Math.floor(viewport.height + 0.001);
      await page.render({ canvas, viewport }).promise;
      if (stamps?.length) await paintStamps(canvas, viewport, stamps);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve));
      canvas.width = canvas.height = 0;
      if (cancelled || !blob) return;
      url = URL.createObjectURL(blob);
      setSrc(url);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        render().catch(() => !cancelled && setFailed(true));
      },
      { rootMargin: "200px" },
    );
    observer.observe(holder.current);

    return () => {
      cancelled = true;
      observer.disconnect();
      if (url) URL.revokeObjectURL(url);
    };
  }, [item, pageNumber, stamps]);

  const sideways = rotation % 180 !== 0;
  const shown = natural && (sideways ? [natural[1], natural[0]] : natural);
  const bare = item.kind === "image" && layout.perPage > 1;
  const sheet = shown && !bare && sheetFor(...shown, item.kind === "image", layout, like, place);
  // The page as it will come out: its own shape, or the sheet it is placed on.
  const [pageWidth, pageHeight] = (sheet ? sheet.page : bare ? null : shown) ?? [];
  const alt = `${item.name}, page ${pageNumber}${pageWidth ? `, ${orientationOf(pageWidth, pageHeight)}` : ""}`;
  const measure = (event) => setNatural([event.target.naturalWidth, event.target.naturalHeight]);

  let content;
  if (!src) {
    content = <span className="text-xs text-stone-500">{failed ? "No preview" : "Loading…"}</span>;
  } else if (!sheet) {
    content = (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt}
        draggable={false}
        onLoad={measure}
        className="max-h-full max-w-full bg-white"
        style={{ transform: `rotate(${rotation}deg)` }}
      />
    );
  } else {
    // The content on its blank page. Sizes are swapped before a quarter turn.
    const [width, height] = sheet.page;
    const { box } = sheet;
    content = (
      <div
        className={`relative bg-white ring-1 ring-stone-300 ${width > height ? "w-full" : "h-full"}`}
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          draggable={false}
          onLoad={measure}
          className="absolute max-w-none"
          style={{
            left: `${((box.x + box.width / 2) / width) * 100}%`,
            top: `${(1 - (box.y + box.height / 2) / height) * 100}%`,
            width: `${((sideways ? box.height : box.width) / width) * 100}%`,
            height: `${((sideways ? box.width : box.height) / height) * 100}%`,
            transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
          }}
        />
      </div>
    );
  }

  return (
    // The box is square so a rotated page still fits inside it.
    <div ref={holder} className="flex aspect-square items-center justify-center bg-ground p-1">
      {content}
    </div>
  );
}
