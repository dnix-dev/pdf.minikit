"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Thumbnail from "./Thumbnail";

export default function PageTile({ page, file, number, pageNumber, letter, layout, like, place, selected, disabled, onSelect, onInsert, onPreview }) {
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
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`group relative select-none rounded-lg border p-1.5 pb-2 ${
        selected ? "border-accent bg-tint ring-2 ring-accent" : "border-line bg-surface"
      } ${isDragging ? "z-10 opacity-70 shadow-sheet" : ""} ${target ? "outline-2 outline-offset-2 outline-accent" : ""}`}
    >
      <button
        type="button"
        className="absolute -left-4 top-1/3 z-10 size-6 rounded-full border border-control bg-surface text-sm leading-none opacity-0 hover:border-accent hover:text-accent focus-visible:opacity-100 group-hover:opacity-100 disabled:hidden pointer-coarse:size-8 pointer-coarse:opacity-100"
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
        <span className="block overflow-hidden rounded border border-[#dddbe4] bg-white">
        <Thumbnail item={file} pageNumber={page.index + 1} rotation={page.rotation} layout={layout} like={like} place={place} stamps={page.stamps} />
        </span>
      </button>
      {/* Selection is shown by the outline, the fill and this check mark. */}
      {selected && (
        <span aria-hidden className="pointer-events-none absolute left-2 top-2 z-10 flex size-5 items-center justify-center rounded bg-accent text-surface">
          <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m3.5 8.5 3 3 6-7" /></svg>
        </span>
      )}
      {/* Shown on hover and focus, and always on touch screens. */}
      <button
        type="button"
        className="absolute right-2 top-2 z-10 flex size-7 items-center justify-center rounded-lg border border-control bg-surface text-ink opacity-0 focus-visible:opacity-100 group-hover:opacity-100 disabled:hidden pointer-coarse:size-11 pointer-coarse:opacity-100"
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
      <div className="mt-1.5 flex items-center justify-between gap-1.5 px-0.5 text-xs font-medium">
        <span className="flex min-w-0 items-center gap-1.5">
          <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: file.colour }} />
          <span className="truncate">
            {letter} · {pageNumber ?? number}
          </span>
        </span>
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          onKeyDown={onKeyDown}
          aria-label={`Move ${what}`}
          className="cursor-grab rounded px-1.5 text-muted hover:text-ink pointer-coarse:px-3 pointer-coarse:py-2"
        >
          ⠿
        </button>
      </div>
    </li>
  );
}
