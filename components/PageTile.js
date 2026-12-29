"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useState } from "react";
import { TrashIcon } from "./PreviewIcons";
import Thumbnail from "./Thumbnail";

/** What a file dragged from the Files list carries: its id. */
export const FILE_DRAG = "application/x-minikit-file";

export default function PageTile({ page, file, number, pageNumber, letter, layout, like, place, selected, disabled, onSelect, onInsert, onPreview, onDelete, onDropFile, handleDrag = false, written }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging, isOver, active } =
    useSortable({ id: page.id, disabled });
  // A file from the Files list is being dragged over this page.
  const [fileOver, setFileOver] = useState(false);
  const { onKeyDown, ...pointerListeners } = listeners ?? {};
  // Screen readers need a unique name; images sharing a page are told apart by their order.
  const what = pageNumber ? `page ${pageNumber}` : `image ${number}`;
  // A whole output page is being dragged over this one.
  const target = isOver && String(active?.id).startsWith("sheet:");

  return (
    <li
      ref={setNodeRef}
      data-tile={page.id}
      // With `handleDrag` only the handle drags, so that a swipe anywhere else scrolls.
      {...(handleDrag ? {} : pointerListeners)}
      onDragOver={(event) => {
        if (!disabled && event.dataTransfer.types.includes(FILE_DRAG)) {
          event.preventDefault();
          setFileOver(true);
        }
      }}
      onDragLeave={() => setFileOver(false)}
      onDrop={(event) => {
        setFileOver(false);
        const id = event.dataTransfer.getData(FILE_DRAG);
        if (!id) return;
        event.preventDefault();
        onDropFile(page.id, id);
      }}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`group relative select-none rounded border p-2 pb-2.5 phone:rounded-[8px] phone:p-1.5 ${
        selected ? "border-accent-fg bg-tint ring-1 ring-inset ring-accent-fg" : "border-line bg-surface"
      } ${isDragging ? "z-10 opacity-70 shadow-sheet" : ""} ${target || fileOver ? "outline-2 outline-offset-2 outline-accent-fg" : ""}`}
    >
      {/* The gap before this page: pointing at it (or tabbing to the button) shows a round +, which takes no room in the grid. */}
      <span className="group/gap absolute -left-[13px] inset-y-0 w-3 phone:hidden min-[900px]:-left-[15px] min-[900px]:w-3.5">
        <button
          type="button"
          className="absolute left-1/2 top-1/3 z-10 flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-accent text-on-accent opacity-0 ring-[3px] ring-surface group-hover/gap:opacity-100 focus-visible:opacity-100 disabled:hidden pointer-coarse:size-8 [@media(hover:none)]:opacity-100"
          disabled={disabled}
          aria-label="Insert page here"
          // Keeps a press on this button from starting a drag.
          onMouseDown={(event) => event.stopPropagation()}
          onTouchStart={(event) => event.stopPropagation()}
          onClick={() => onInsert(page.id)}
        >
          <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M8 3v10M3 8h10" />
          </svg>
        </button>
      </span>
      <button title="Click to select, double-click to preview"
        data-tip-once="page-clicks"
        type="button"
        className="block w-full touch-manipulation"
        aria-pressed={selected}
        aria-label={`Select ${what}, from ${file.name}`}
        onDoubleClick={() => onPreview(page.id)}
        onClick={(event) =>
          // The second click of a double-click must not undo the first one's selection. On a phone it is
          // passed on, to be counted as a double tap.
          (handleDrag || event.detail < 2) &&
          onSelect(page.id, {
            // Each click adds a page to the selection, or takes it off again. Shift runs a range.
            toggle: !event.shiftKey || event.ctrlKey || event.metaKey,
            range: event.shiftKey,
          })
        }
      >
        <span className="block overflow-hidden rounded bg-well phone:[&>div]:aspect-auto phone:[&>div]:h-[170px] short:[&>div]:!h-[100px]">
        <Thumbnail item={file} pageNumber={page.index + 1} rotation={page.rotation} layout={layout} like={like} place={place} photo={page} stamps={page.stamps} written={written} />
        </span>
      </button>
      {/* Selection is shown by the outline, the fill and this check mark. */}
      {selected && (
        <span aria-hidden className="pointer-events-none absolute left-3 top-3 z-10 flex size-6 items-center justify-center rounded-full bg-accent text-on-accent">
          <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m3.5 8.5 3 3 6-7" /></svg>
        </span>
      )}
      {/* Over the top right of the thumbnail: shown when the card is pointed at or has keyboard focus, and always on touch screens. */}
      <button
        type="button"
        className="absolute right-[14px] top-[14px] z-10 flex size-7 phone:hidden items-center justify-center rounded-full bg-surface text-ink opacity-0 shadow-[0_1px_4px_rgba(0,0,0,0.18)] group-hover:opacity-100 group-has-[:focus-visible]:opacity-100 hover:bg-ink hover:text-surface focus-visible:bg-ink focus-visible:text-surface disabled:hidden pointer-coarse:size-11 [@media(hover:none)]:opacity-100"
        disabled={disabled}
        aria-label={`Preview page ${pageNumber ?? number}`}
        title="Preview"
        onMouseDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
        onClick={() => onPreview(page.id)}
      >
        <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <circle cx="7" cy="7" r="4.5" />
          <path d="m10.5 10.5 3 3" />
        </svg>
      </button>
      {/* Beside the magnifying glass; deleting can be undone with Undo. */}
      <button
        type="button"
        className="absolute right-[48px] top-[14px] z-10 flex size-7 phone:hidden items-center justify-center rounded-full bg-surface text-ink opacity-0 shadow-[0_1px_4px_rgba(0,0,0,0.18)] group-hover:opacity-100 group-has-[:focus-visible]:opacity-100 hover:bg-[#d93025] hover:text-white focus-visible:bg-[#d93025] focus-visible:text-white disabled:hidden pointer-coarse:right-[64px] pointer-coarse:size-11 [@media(hover:none)]:opacity-100"
        disabled={disabled}
        aria-label={`Delete page ${pageNumber ?? number}`}
        title="Delete page"
        onMouseDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
        onClick={() => onDelete(page.id)}
      >
        <TrashIcon size={14} />
      </button>
      <div className="mt-2 flex items-center justify-between gap-1.5 px-0.5 text-sm font-medium">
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
          {...(handleDrag ? pointerListeners : {})}
          aria-label={`Move ${what}`}
          title="Drag to move this page, or focus it and use the arrow keys"
          className="cursor-grab rounded px-1.5 text-muted hover:text-ink pointer-coarse:px-3 pointer-coarse:py-2 phone:flex phone:size-10 phone:touch-none phone:items-center phone:justify-center phone:p-0"
        >
          ⠿
        </button>
      </div>
    </li>
  );
}
