"use client";

import { useState } from "react";
import Dropdown from "./Dropdown";
import { IMAGE_ACCEPT, readableImage } from "@/lib/image-types";
import { MAX_WATERMARK, NUMBER_PLACES, printable } from "@/lib/page-text";

const SLIDERS = [
  ["imageSize", "Size", 10, 100],
  ["imageOpacity", "Strength", 5, 100],
];

const row = "flex h-[34px] items-center rounded bg-tint pl-2.5 focus-within:ring-2 focus-within:ring-accent-fg pointer-coarse:h-11";
const label = "w-[70px] shrink-0 text-[11px] font-semibold text-muted";

/** The page number and watermark settings, the same in the side panel and in a phone's export sheet. */
export default function PageTextFields({ value, onChange }) {
  const set = (changes) => onChange((current) => ({ ...current, ...changes }));
  const [unread, setUnread] = useState(false);

  async function choose(event) {
    const [picked] = event.target.files;
    event.target.value = "";
    if (!picked) return;
    setUnread(false);
    try {
      const file = await readableImage(picked);
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      const image = { file, url: URL.createObjectURL(file), width: bitmap.width, height: bitmap.height };
      bitmap.close();
      replace(image);
    } catch {
      setUnread(true);
    }
  }

  function replace(image) {
    if (value.image) URL.revokeObjectURL(value.image.url);
    set({ image });
  }
  return (
    <div className="space-y-1.5">
      <div className="flex items-center">
        <span className={`${label} pl-2.5 !w-20`}>Numbers</span>
        <Dropdown
          className="h-[34px] min-w-0 flex-1 rounded border border-control bg-surface px-3 text-xs font-medium pointer-coarse:h-11"
          ariaLabel="Page numbers"
          title=""
          value={value.numbers}
          options={NUMBER_PLACES}
          onChange={(numbers) => set({ numbers })}
        />
      </div>
      {value.numbers !== "none" && (
        <label className="flex min-h-8 items-center gap-2 pl-2.5 text-xs pointer-coarse:min-h-11">
          <input type="checkbox" className="size-4 accent-accent" checked={value.ofTotal} onChange={(event) => set({ ofTotal: event.target.checked })} />
          Show the total, as in “1 of 5”
        </label>
      )}
      <label className={row}>
        <span className={label}>Watermark</span>
        <input
          className="h-full min-w-0 flex-1 rounded bg-transparent pr-2.5 text-[13px] text-ink placeholder:text-muted/90 lg:text-xs"
          value={value.watermark}
          maxLength={MAX_WATERMARK}
          placeholder="Confidential"
          autoComplete="off"
          onChange={(event) => set({ watermark: event.target.value })}
        />
      </label>
      {printable(value.watermark) !== value.watermark.replace(/\s+/g, " ") && (
        <p className="pl-2.5 text-xs text-muted">Some characters cannot be drawn and will show as “?”.</p>
      )}
      <div className="flex items-center gap-2">
        <label className="flex min-h-[34px] min-w-0 flex-1 cursor-pointer items-center justify-center rounded border border-control bg-surface px-3 text-xs font-medium hover:bg-tint has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-fg pointer-coarse:min-h-11">
          <input type="file" accept={IMAGE_ACCEPT} className="sr-only" onChange={choose} />
          <span className="truncate">{value.image ? value.image.file.name : "Add watermark image"}</span>
        </label>
        {value.image && (
          <button type="button" className="rounded px-1 text-xs font-semibold text-accent-fg underline underline-offset-2 pointer-coarse:min-h-11" aria-label="Remove watermark image" onClick={() => replace(null)}>
            Remove
          </button>
        )}
      </div>
      {unread && (
        <p role="alert" className="pl-2.5 text-xs text-red-700 dark:text-red-400">
          That image could not be read.
        </p>
      )}
      {value.image &&
        SLIDERS.map(([key, name, min, max]) => (
          <label key={key} className="flex min-h-8 items-center gap-2 pl-2.5 pointer-coarse:min-h-11">
            <span className="w-[70px] shrink-0 text-[11px] font-semibold text-muted">{name}</span>
            <input type="range" min={min} max={max} step="5" className="min-w-0 flex-1 accent-accent" value={value[key]} onChange={(event) => set({ [key]: Number(event.target.value) })} />
            <span className="w-9 shrink-0 text-right text-xs tabular-nums text-muted">{value[key]}%</span>
          </label>
        ))}
    </div>
  );
}
