"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Thumbnail from "./Thumbnail";

export default function PageTile({ page, file, number, pageNumber, layout, like, place, selected, disabled, onSelect, onInsert, onPreview }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging, isOver, active } =
    useSortable({ id: page.id, disabled });
  const { onKeyDown, ...pointerListeners } = listeners ?? {};
  // Screen readers need a unique name; images sharing a page are told apart by their order.
  const what = pageNumber ? `page ${pageNumber}` : `image ${number}`;
  // A whole output page is being dragged over this one.
  const target = isOver && String(active?.id).startsWith("sheet:");

  return (
    <li
      ref={setNodeRef}
      data-tile={page.id}
      {...pointerListeners}
      style={{ transform: CSS.Translate.toString(transform), transition, borderLeftColor: file.colour }}
      className={`group relative select-none rounded border border-l-4 bg-white dark:bg-stone-900 ${
        selected
          ? "border-stone-900 ring-2 ring-stone-900 dark:border-stone-100 dark:ring-stone-100"
          : "border-stone-200 dark:border-stone-700"
      } ${isDragging ? "z-10 opacity-70 shadow-lg" : ""} ${target ? "outline-2 outline-offset-2 outline-stone-900 dark:outline-stone-100" : ""}`}
    >
      <button
        type="button"
        className="absolute -left-4 top-1/3 z-10 size-6 rounded-full border border-stone-300 bg-white text-sm leading-none hover:border-stone-900 dark:border-stone-600 dark:bg-stone-800 disabled:hidden"
        disabled={disabled}
        aria-label={`Insert files before ${what}`}
        title="Insert files here"
        // Keeps a press on this button from starting a drag.
        onMouseDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
        onClick={() => onInsert(page.id)}
      >
        +
      </button>
      <button
        type="button"
        className="block w-full touch-manipulation"
        aria-pressed={selected}
        aria-label={`Select ${what}, from ${file.name}`}
        onDoubleClick={() => onPreview(page.id)}
        onClick={(event) =>
          // The second click of a double-click must not undo the first one's selection.
          event.detail < 2 &&
          onSelect(page.id, {
            // Touch has no Ctrl key, so each tap adds or removes a page.
            toggle: event.ctrlKey || event.metaKey || event.nativeEvent.pointerType === "touch",
            range: event.shiftKey,
          })
        }
      >
        <Thumbnail item={file} pageNumber={page.index + 1} rotation={page.rotation} layout={layout} like={like} place={place} stamps={page.stamps} />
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
        onClick={() => onPreview(page.id)}
      >
          <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
            <circle cx="7" cy="7" r="4.5" />
            <path d="m10.5 10.5 3 3" />
          </svg>
      </button>
      <div className="flex items-center justify-between border-t border-stone-200 dark:border-stone-700 px-2 text-xs">
        <span className="py-1">{pageNumber}</span>
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          onKeyDown={onKeyDown}
          aria-label={`Move ${what}`}
          className="cursor-grab px-2 py-1 text-stone-500 pointer-coarse:px-3 pointer-coarse:py-2 dark:text-stone-400"
        >
          ⠿
        </button>
      </div>
    </li>
  );
}
