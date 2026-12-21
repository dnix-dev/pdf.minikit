"use client";

import { useDraggable, useDroppable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useState } from "react";
import { layoutFor, sheetFor } from "@/lib/layout";
import { SHEET_PREFIX } from "./SheetFrame";

/** One image where it goes on the finished page. */
function Placed({ file, page, layout, like, slot, paper }) {
  const [src, setSrc] = useState(null);
  const [natural, setNatural] = useState(null);
  useEffect(() => {
    const url = URL.createObjectURL(file.file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const sideways = page.rotation % 180 !== 0;
  const shown = natural && (sideways ? [natural[1], natural[0]] : natural);
  const box = shown && sheetFor(...shown, true, layout, like, page.place, slot).box;
  const [width, height] = paper;

  return (
    src && (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        draggable={false}
        onLoad={(event) => setNatural([event.target.naturalWidth, event.target.naturalHeight])}
        className={`absolute max-w-none ${box ? "" : "invisible"}`}
        style={
          box && {
            left: `${((box.x + box.width / 2) / width) * 100}%`,
            top: `${(1 - (box.y + box.height / 2) / height) * 100}%`,
            width: `${((sideways ? box.height : box.width) / width) * 100}%`,
            height: `${((sideways ? box.width : box.height) / height) * 100}%`,
            transform: `translate(-50%, -50%) rotate(${page.rotation}deg)`,
          }
        }
      />
    )
  );
}

/** The finished page of several images, drawn small. */
export function SheetPicture({ sheet, fileOf, options, likes }) {
  const layout = layoutFor(sheet[0], options);
  const paper = sheetFor(1, 1, true, layout, likes.get(sheet[0].id)).page;

  return (
    <div className="flex aspect-square items-center justify-center bg-white p-1">
      <div
        className={`relative overflow-hidden shadow-sm ring-1 ring-stone-300 ${paper[0] > paper[1] ? "w-full" : "h-full"}`}
        style={{ aspectRatio: `${paper[0]} / ${paper[1]}` }}
      >
        {sheet.map((page, slot) => (
          <Placed key={page.id} file={fileOf(page)} page={page} layout={layout} like={likes.get(page.id)} slot={slot} paper={paper} />
        ))}
      </div>
    </div>
  );
}

/**
 * A page holding several images, as one thumbnail of the finished page. Selecting it
 * selects them all, and offers to open the frame that shows each one.
 */
export default function SheetCard({ sheet, number, fileOf, options, likes, selected, disabled, onSelect, onInsert, onPreview, onOpen }) {
  const id = `${SHEET_PREFIX}${sheet[0].id}`;
  const drag = useDraggable({ id, disabled });
  const drop = useDroppable({ id, disabled });
  const target = drop.isOver && drop.active?.id !== drop.over?.id;
  const chosen = sheet.every((page) => selected.has(page.id));
  const ids = sheet.map((page) => page.id);
  const what = `page ${number}`;

  return (
    <li
      ref={(node) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
      {...drag.listeners}
      data-tile={ids.join(" ")}
      style={{ transform: CSS.Translate.toString(drag.transform), borderLeftColor: fileOf(sheet[0]).colour }}
      className={`group relative select-none rounded border border-l-4 bg-white dark:bg-stone-900 ${
        chosen
          ? "border-stone-900 ring-2 ring-stone-900 dark:border-stone-100 dark:ring-stone-100"
          : "border-stone-200 dark:border-stone-700"
      } ${drag.isDragging ? "z-10 opacity-70 shadow-lg" : ""} ${target ? "outline-2 outline-offset-2 outline-stone-900 dark:outline-stone-100" : ""}`}
    >
      <button
        type="button"
        className="absolute -left-4 top-1/3 z-10 size-6 rounded-full border border-stone-300 bg-white text-sm leading-none hover:border-stone-900 dark:border-stone-600 dark:bg-stone-800 disabled:hidden"
        disabled={disabled}
        aria-label={`Insert files before ${what}`}
        title="Insert files here"
        onMouseDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
        onClick={() => onInsert(sheet[0].id)}
      >
        +
      </button>
      <button
        type="button"
        className="block w-full touch-manipulation"
        aria-pressed={chosen}
        aria-label={`Select ${what}, with ${sheet.length} ${sheet.length === 1 ? "image" : "images"}`}
        onDoubleClick={() => onPreview(ids)}
        onClick={(event) =>
          event.detail < 2 &&
          onSelect(ids, {
            toggle: event.ctrlKey || event.metaKey || event.nativeEvent.pointerType === "touch",
            range: event.shiftKey,
          })
        }
      >
        <SheetPicture sheet={sheet} fileOf={fileOf} options={options} likes={likes} />
      </button>
      {/* Shown on hover and focus, and always on touch screens. */}
      <button
        type="button"
        className="absolute right-1 top-1 z-10 flex size-7 items-center justify-center rounded-md border border-stone-300 bg-white text-stone-900 opacity-0 shadow focus-visible:opacity-100 group-hover:opacity-100 disabled:hidden pointer-coarse:size-11 pointer-coarse:opacity-100 dark:border-stone-600 dark:bg-stone-800 dark:text-stone-100"
        disabled={disabled}
        aria-label={`Preview ${what}`}
        title="Preview"
        onMouseDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
        onClick={() => onPreview(ids)}
      >
          <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
            <circle cx="7" cy="7" r="4.5" />
            <path d="m10.5 10.5 3 3" />
          </svg>
      </button>
      {chosen && (
        <button
          type="button"
          className="absolute bottom-8 right-1 z-10 flex size-7 items-center justify-center rounded-md bg-stone-900 text-white shadow pointer-coarse:size-11 dark:bg-stone-100 dark:text-stone-900"
          aria-label={`Show the images on ${what}`}
          title="Show the images on this page"
          onMouseDown={(event) => event.stopPropagation()}
          onTouchStart={(event) => event.stopPropagation()}
          onClick={onOpen}
        >
          <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
            <path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9" />
          </svg>
        </button>
      )}
      <div className="flex items-center justify-between border-t border-stone-200 px-2 text-xs dark:border-stone-700">
        <span className="py-1">{number}</span>
        <button
          type="button"
          ref={drag.setActivatorNodeRef}
          {...drag.attributes}
          disabled={disabled}
          aria-label={`Move output ${what}`}
          className="cursor-grab px-2 py-1 text-stone-500 pointer-coarse:px-3 pointer-coarse:py-2 dark:text-stone-400"
        >
          ⠿
        </button>
      </div>
    </li>
  );
}
