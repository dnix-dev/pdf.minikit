"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { sheetFor } from "@/lib/layout";
import { tiltFit } from "@/lib/picture-edit";
import { paintStamps } from "@/lib/stamps";
import PageText from "./PageText";
import { hasPageText } from "@/lib/page-text";

const WIDTH = 160;
// A page number at its own size is a few pixels high here, so it is drawn this large at least.
const LEAST_NUMBER = 0.05;

/** The images added on a picture, laid over its whole page. They are in thousandths of the page. */
export function StampLayer({ stamps: all, aspect, under = false }) {
  // Those marked behind go under the picture, the rest over it.
  const stamps = useMemo(() => all.filter((stamp) => Boolean(stamp.behind) === under), [all, under]);
  const [urls, setUrls] = useState([]);
  useEffect(() => {
    const made = stamps.map((stamp) => URL.createObjectURL(stamp.file));
    setUrls(made);
    return () => made.forEach((url) => URL.revokeObjectURL(url));
  }, [stamps]);
  return stamps.map((stamp, i) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={stamp.id}
      src={urls[i]}
      alt=""
      draggable={false}
      className="absolute max-w-none"
      style={{
        left: `${(stamp.cx - stamp.width / 2) / 10}%`,
        top: `${stamp.cy / 10 - (stamp.height / 10) * (aspect / 2)}%`,
        width: `${stamp.width / 10}%`,
        // Sizes are in thousandths of the picture's width; the layer's height is its own.
        height: `${(stamp.height / 10) * aspect}%`,
        // Turned about its middle. `turn` runs anticlockwise, as in the PDF.
        transform: stamp.turn || stamp.flipX || stamp.flipY ? `rotate(${-(stamp.turn ?? 0)}deg) scale(${stamp.flipX ? -1 : 1}, ${stamp.flipY ? -1 : 1})` : undefined,
      }}
    />
  ));
}

/** A page's shape in words, for the picture's description. */
function orientationOf(width, height) {
  return width > height ? "landscape" : width < height ? "portrait" : "square";
}

/** Renders one page, only once it scrolls into view. */
export default function Thumbnail({ item, pageNumber, rotation = 0, layout, like, place, stamps, photo, written }) {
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
  const marked = written && hasPageText(written.settings);
  let sheet = shown && sheetFor(...shown, item.kind === "image", layout, like, place);
  // A PDF page's own size in points, which what is written on it is measured by.
  let points = sheet?.page;
  if (marked && shown && item.kind === "pdf") {
    const [across, down] = item.sizes[pageNumber - 1];
    const own = sideways ? [down, across] : [across, down];
    points = sheetFor(...own, false, layout, like)?.page ?? own;
    // Framed even when left as it is, so that the text has the page's edges to go by.
    sheet ??= { page: shown, box: { x: 0, y: 0, width: shown[0], height: shown[1] } };
  }
  // The page as it will come out: its own shape, or the sheet it is placed on.
  const [pageWidth, pageHeight] = (sheet ? sheet.page : shown) ?? [];
  const alt = `${item.name}, page ${pageNumber}${pageWidth ? `, ${orientationOf(pageWidth, pageHeight)}` : ""}`;
  const measure = (event) => setNatural([event.target.naturalWidth, event.target.naturalHeight]);

  // A picture's own tilt and mirroring, applied to the image before the page's rotation.
  const tilt = (item.kind === "image" && photo?.tilt) || 0;
  const mirrored = item.kind === "image" && (photo?.flipX || photo?.flipY) ? ` scale(${photo.flipX ? -1 : 1}, ${photo.flipY ? -1 : 1})` : "";
  const turnedBy = (width, height) => `rotate(${rotation + tilt}deg)${tilt ? ` scale(${tiltFit(width, height, tilt)})` : ""}${mirrored}`;

  let content;
  if (!src) {
    content = <span className="text-xs text-stone-500">{failed ? "No preview" : "Loading…"}</span>;
  } else if (!sheet && item.kind === "image" && stamps?.length && shown) {
    // The picture, and the images on it, in a frame the shape of the picture as turned.
    const [across, down] = shown;
    content = (
      <div
        className={`relative bg-white ${across > down ? "w-full" : "h-full"}`}
        style={{ aspectRatio: `${across} / ${down}` }}
      >
        <StampLayer stamps={stamps} aspect={across / down} under />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          draggable={false}
          onLoad={measure}
          className="absolute left-1/2 top-1/2 max-w-none"
          style={{
            width: `${(sideways ? down / across : 1) * 100}%`,
            height: `${(sideways ? across / down : 1) * 100}%`,
            transform: `translate(-50%, -50%) ${turnedBy(across, down)}`,
          }}
        />
        <StampLayer stamps={stamps} aspect={across / down} />
      </div>
    );
  } else if (!sheet) {
    content = (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt}
        draggable={false}
        onLoad={measure}
        className="max-h-full max-w-full bg-white"
        style={{ transform: turnedBy(...(shown ?? [1, 1])) }}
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
        {item.kind === "image" && stamps?.length > 0 && (
          <div className="absolute inset-0">
            <StampLayer stamps={stamps} aspect={width / height} under />
          </div>
        )}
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
            transform: `translate(-50%, -50%) ${turnedBy(box.width, box.height)}`,
          }}
        />
        {item.kind === "image" && stamps?.length > 0 && (
          <div className="absolute inset-0">
            <StampLayer stamps={stamps} aspect={width / height} />
          </div>
        )}
        {marked && <PageText points={points} at={written} settings={written.settings} least={LEAST_NUMBER} />}
      </div>
    );
  }

  return (
    // The box is square so a rotated page still fits inside it.
    <div ref={holder} className="flex aspect-square items-center justify-center bg-well p-1">
      {content}
    </div>
  );
}
