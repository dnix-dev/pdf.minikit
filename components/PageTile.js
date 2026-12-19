"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Thumbnail from "./Thumbnail";

export default function PageTile({ page, file, number, layout, like, place, selected, disabled, onSelect, onInsert, onPreview }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: page.id, disabled });
  const { onKeyDown, ...pointerListeners } = listeners ?? {};

  return (
    <li
      ref={setNodeRef}
      {...pointerListeners}
      style={{ transform: CSS.Translate.toString(transform), transition, borderLeftColor: file.colour }}
      className={`relative select-none rounded border border-l-4 bg-white dark:bg-stone-900 ${
        selected
          ? "border-stone-900 ring-2 ring-stone-900 dark:border-stone-100 dark:ring-stone-100"
          : "border-stone-200 dark:border-stone-700"
      } ${isDragging ? "z-10 opacity-70 shadow-lg" : ""}`}
    >
      <button
        type="button"
        className="absolute -left-4 top-1/3 z-10 size-6 rounded-full border border-stone-300 bg-white text-sm leading-none hover:border-stone-900 dark:border-stone-600 dark:bg-stone-800 disabled:hidden"
        disabled={disabled}
        aria-label={`Insert files before page ${number}`}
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
        aria-label={`Select page ${number}, from ${file.name}`}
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
        <Thumbnail item={file} pageNumber={page.index + 1} rotation={page.rotation} layout={layout} like={like} place={place} />
      </button>
      <div className="flex items-center justify-between border-t border-stone-200 dark:border-stone-700 px-2 text-xs">
        <span className="py-1">{number}</span>
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          onKeyDown={onKeyDown}
          aria-label={`Move page ${number}`}
          className="cursor-grab px-2 py-1 text-stone-500 pointer-coarse:px-3 pointer-coarse:py-2 dark:text-stone-400"
        >
          ⠿
        </button>
      </div>
    </li>
  );
}
