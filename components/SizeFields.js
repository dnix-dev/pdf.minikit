"use client";

import { useState } from "react";
import { MARGIN_UNITS } from "@/lib/layout";

/**
 * The width and height of the chosen image, typed in millimetres or inches. `width`, `height` and `most`, the page
 * as [width, height], are in PDF points. With `locked`, the other side follows the one typed. `onSize(width, height)`
 * gets points; a value is taken on Enter or on leaving the box.
 */
export default function SizeFields({ width, height, most, locked, unit, onUnit, onSize, disabled }) {
  // What is being typed, and into which side.
  const [typed, setTyped] = useState(null);
  const { points, decimals } = MARGIN_UNITS[unit];
  const shown = (length) => String(Number((length / points).toFixed(decimals)));

  function commit() {
    if (!typed) return;
    setTyped(null);
    const length = Number(typed.text.replace(",", ".")) * points;
    const before = typed.side === "width" ? width : height;
    if (!(length > 0) || shown(length) === shown(before)) return;
    let [across, down] = typed.side === "width" ? [length, height] : [width, length];
    if (locked) {
      // Both change together, and stop together at the edge of the page.
      const by = Math.min(length / before, most[0] / width, most[1] / height);
      [across, down] = [width * by, height * by];
    }
    onSize(Math.min(across, most[0]), Math.min(down, most[1]));
  }

  const field = (side, letter, length) => (
    <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg bg-tint px-2.5 text-muted focus-within:ring-2 focus-within:ring-accent-fg pointer-coarse:h-11">
      <span aria-hidden>{letter}</span>
      <input
        type="text"
        inputMode="decimal"
        aria-label={`Image ${side} in ${unit === "mm" ? "millimetres" : "inches"}`}
        disabled={disabled}
        value={typed?.side === side ? typed.text : shown(length)}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setTyped({ side, text: event.target.value.replace(/[^\d.,]/g, "").slice(0, 7) })}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
          else if (event.key === "Escape" && typed) setTyped(null);
          else if (event.key === "Escape" || event.key === "Tab") return;
          // The preview's keys, such as the arrows that turn pages, are not for this box.
          event.stopPropagation();
          if (event.key === "Escape") event.preventDefault();
        }}
        // 16px on a phone: below that, an iPhone zooms the page in when the box is tapped.
        className="min-w-0 flex-1 bg-transparent text-right text-base tabular-nums text-ink outline-none disabled:opacity-40 lg:text-sm"
      />
    </label>
  );

  return (
    <div role="group" aria-label="Exact image size" className="flex items-center gap-2 text-sm font-medium">
      {field("width", "W", width)}
      {field("height", "H", height)}
      <button
        type="button"
        className="h-9 w-10 shrink-0 rounded-lg bg-tint text-ink pointer-coarse:h-11"
        aria-label={`Measured in ${unit === "mm" ? "millimetres" : "inches"}. Change unit`}
        onClick={() => onUnit(unit === "mm" ? "in" : "mm")}
      >
        {unit}
      </button>
    </div>
  );
}
