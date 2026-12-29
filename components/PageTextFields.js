"use client";

import { useRef, useState } from "react";
import PageText from "./PageText";
import { ChevronDownIcon, CloseIcon, ImagePlusIcon } from "./PreviewIcons";
import { IMAGE_ACCEPT, readableImage } from "@/lib/image-types";
import { MAX_WATERMARK, NUMBER_PLACES, pageTextSummary, printable } from "@/lib/page-text";

const SLIDERS = [
  ["imageSize", "Size", 10, 100],
  ["imageOpacity", "Strength", 5, 100],
];
const PLACES = NUMBER_PLACES.filter((place) => place.value !== "none");
// Where each place's button sits on the small page.
const SPOTS = { bottom: "bottom-2 left-1/2 -translate-x-1/2", "bottom-right": "bottom-2 right-2", "top-right": "right-2 top-2" };

/** The heading's words and chevron, with what is set in one line while the section is shut. */
export function PageTextHeading({ value, total, open }) {
  const summary = pageTextSummary(value, total);
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold">Numbers &amp; watermark</span>
        {!open && (
          <span className="block truncate text-xs font-normal text-muted" title={summary}>
            {summary}
          </span>
        )}
      </span>
      <span aria-hidden className={`flex shrink-0 transition-transform ${open ? "rotate-180" : ""}`}>
        <ChevronDownIcon size={16} />
      </span>
    </>
  );
}

function Switch({ label, checked, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="group/switch flex min-h-9 w-full items-center justify-between gap-3 rounded text-[13px] font-medium text-ink pointer-coarse:min-h-11" onClick={() => onChange(!checked)}>
      {label}
      <span aria-hidden className="relative h-6 w-10 shrink-0 rounded-full bg-control transition-colors group-aria-checked/switch:bg-accent">
        <span className="absolute left-0.5 top-0.5 size-5 rounded-full bg-surface transition-transform group-aria-checked/switch:translate-x-4 group-aria-checked/switch:bg-on-accent" />
      </span>
    </button>
  );
}

/**
 * The page number and watermark settings, the same in the side panel and in a phone's export sheet. `sample` is the
 * size of the first page in points, which the small page is shaped like, and `total` how many pages there are.
 */
export default function PageTextFields({ value, onChange, sample: [width, height], total }) {
  const set = (changes) => onChange((current) => ({ ...current, ...changes }));
  const [unread, setUnread] = useState(false);
  const spots = useRef(null);
  const textBox = useRef(null);
  const numbered = value.numbers !== "none";
  const place = (numbers) => set({ numbers, lastNumbers: numbers });
  // The small page fits 150 by 180, whatever the shape.
  const wide = Math.min(150, (180 * width) / height);

  function step(event) {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    event.stopPropagation();
    const next = (PLACES.findIndex((spot) => spot.value === value.numbers) + by + PLACES.length) % PLACES.length;
    place(PLACES[next].value);
    spots.current.children[next].focus();
  }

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
    <div className="space-y-2">
      <Switch label="Page numbers" checked={numbered} onChange={(on) => set({ numbers: on ? value.lastNumbers : "none" })} />
      {/* A page is white in both themes, as it will be in the PDF. */}
      <div className="relative mx-auto overflow-hidden rounded-md border border-control bg-white shadow-sheet" style={{ width: wide, height: (wide * height) / width }}>
        <span aria-hidden className="absolute inset-x-5 inset-y-10 flex flex-col justify-between">
          {[0, 1, 2, 3].map((line) => (
            <span key={line} className="h-1 bg-stone-200" />
          ))}
        </span>
        {/* The watermark just as the export places it. The number is on its button. */}
        <PageText points={[width, height]} at={{ number: 1, total }} settings={{ ...value, numbers: "none" }} />
        {numbered && (
          <div ref={spots} role="radiogroup" aria-label="Page number position" onKeyDown={step}>
            {PLACES.map((spot) => {
              const chosen = spot.value === value.numbers;
              return (
                <button
                  key={spot.value}
                  type="button"
                  role="radio"
                  aria-checked={chosen}
                  aria-label={spot.label}
                  title={spot.label}
                  tabIndex={chosen ? 0 : -1}
                  // The unseen surround makes it easier to hit.
                  className={`absolute z-20 flex h-5 min-w-9 items-center justify-center whitespace-nowrap rounded px-1 text-[10px] font-semibold before:absolute before:-inset-x-0.5 before:-inset-y-2.5 ${SPOTS[spot.value]} ${
                    chosen ? "bg-accent text-on-accent ring-1 ring-stone-600" : "border border-dashed border-stone-400 hover:bg-stone-100"
                  }`}
                  onClick={() => place(spot.value)}
                >
                  {chosen && (value.ofTotal ? `1 of ${total}` : "1")}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {numbered && (
        <>
          <p className="text-center text-xs text-muted">Pick a spot for the number</p>
          <Switch label={`Show total (1 of ${total})`} checked={value.ofTotal} onChange={(ofTotal) => set({ ofTotal })} />
        </>
      )}

      <label htmlFor="watermark" className="block pt-1 text-xs text-muted">
        Watermark
      </label>
      <div className="!mt-1 flex gap-2">
        <div className="flex h-10 min-w-0 flex-1 items-center rounded-lg bg-tint focus-within:ring-2 focus-within:ring-accent-fg pointer-coarse:h-11">
          <input
            id="watermark"
            ref={textBox}
            className="h-full min-w-0 flex-1 rounded-lg bg-transparent px-3 text-[13px] text-ink placeholder:text-muted"
            value={value.watermark}
            maxLength={MAX_WATERMARK}
            placeholder="e.g. Confidential"
            autoComplete="off"
            onChange={(event) => set({ watermark: event.target.value })}
          />
          {value.watermark && (
            <button
              type="button"
              className="flex size-10 shrink-0 items-center justify-center rounded-lg text-muted hover:text-ink pointer-coarse:size-11"
              aria-label="Clear watermark text"
              title="Clear"
              onClick={() => {
                set({ watermark: "" });
                textBox.current.focus();
              }}
            >
              <CloseIcon size={14} />
            </button>
          )}
        </div>
        <label className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-tint text-ink hover:bg-well has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-fg pointer-coarse:size-11" title="Add watermark image">
          <input type="file" accept={IMAGE_ACCEPT} aria-label="Add watermark image" className="sr-only" onChange={choose} />
          <ImagePlusIcon size={18} />
        </label>
      </div>
      {printable(value.watermark) !== value.watermark.replace(/\s+/g, " ") && (
        <p className="text-xs text-muted">Some characters cannot be drawn and will show as “?”.</p>
      )}
      {unread && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-400">
          That image could not be read.
        </p>
      )}
      {value.image && (
        <>
          <div className="flex items-center gap-2 rounded-lg bg-tint p-1 pl-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={value.image.url} alt="" className="size-8 shrink-0 rounded bg-white object-contain" />
            <span className="min-w-0 flex-1 truncate text-xs font-medium" title={value.image.file.name}>
              {value.image.file.name}
            </span>
            <button type="button" className="flex size-9 shrink-0 items-center justify-center rounded text-muted hover:text-ink pointer-coarse:size-11" aria-label="Remove watermark image" title="Remove" onClick={() => replace(null)}>
              <CloseIcon size={14} />
            </button>
          </div>
          {SLIDERS.map(([key, name, min, max]) => (
            <label key={key} className="flex min-h-8 items-center gap-2 pointer-coarse:min-h-11">
              <span className="w-16 shrink-0 text-xs text-muted">{name}</span>
              <input type="range" min={min} max={max} step="5" className="min-w-0 flex-1 accent-accent" value={value[key]} onChange={(event) => set({ [key]: Number(event.target.value) })} />
              <span className="w-9 shrink-0 text-right text-xs tabular-nums text-muted">{value[key]}%</span>
            </label>
          ))}
        </>
      )}
    </div>
  );
}
