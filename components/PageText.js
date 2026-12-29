"use client";

import { imageMark, pageText } from "@/lib/page-text";

// Arial has Helvetica's widths, so the screen measures as the export does.
const FONT = "Helvetica, Arial, sans-serif";
let measure;
function widthOf(text, bold) {
  measure ??= document.createElement("canvas").getContext("2d");
  measure.font = `${bold ? 700 : 400} 100px ${FONT}`;
  return measure.measureText(text).width / 100;
}

/**
 * The page numbers and watermark as the export will write them, laid over a page `width` by `height` points, over
 * everything on it and out of the pointer's way. `least` makes the number that share of the short side at least,
 * where the page is shown too small to read it at its own size.
 */
export default function PageText({ points: [width, height], at, settings, least }) {
  const items = pageText({ width, height }, at, settings, widthOf, least);
  const picture = imageMark({ width, height }, settings);
  if (items.length === 0 && !picture) return null;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden className="pointer-events-none absolute inset-0 z-10 size-full overflow-hidden">
      {/* Under the words, as in the export. */}
      {picture && <image href={settings.image.url} {...picture} preserveAspectRatio="none" />}
      {items.map((item) => (
        <text
          key={item.bold ? "watermark" : "number"}
          x={item.x}
          y={item.y}
          transform={`rotate(${-item.angle} ${item.x} ${item.y})`}
          textAnchor="middle"
          fontFamily={FONT}
          fontSize={item.size}
          fontWeight={item.bold ? 700 : 400}
          fill={`rgb(${Array(3).fill(Math.round(item.gray * 255))})`}
          fillOpacity={item.opacity}
        >
          {item.text}
        </text>
      ))}
    </svg>
  );
}
