"use client";

import { useDraggable, useDroppable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import PerPageSelect from "./PerPageSelect";

export const SHEET_PREFIX = "sheet:";

/** Surrounds the thumbnails of images that share one page. The handle below them drags them all. */
export default function SheetFrame({ id, number, columns, perPage, disabled, onPerPage, onClose, children }) {
  const drag = useDraggable({ id: `${SHEET_PREFIX}${id}`, disabled });
  const drop = useDroppable({ id: `${SHEET_PREFIX}${id}`, disabled });
  const target = drop.isOver && drop.active?.id !== drop.over?.id;

  return (
    <li
      ref={(node) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
      aria-label={`Output page ${number}`}
      className={`rounded-lg border bg-page p-2 ${
        target ? "border-accent outline-2 outline-accent" : "border-control"
      } ${drag.isDragging ? "relative z-20 opacity-70 shadow-sheet" : ""}`}
      style={{ gridColumn: `span ${columns}`, transform: CSS.Translate.toString(drag.transform) }}
    >
      <ol className="grid items-start gap-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {children}
      </ol>
      <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-1">
        <p className="flex items-center gap-1 text-xs font-medium">
          {number}
          <button
            type="button"
            className="px-1 py-1 text-muted hover:text-ink pointer-coarse:min-h-11 pointer-coarse:px-2"
            aria-label={`Close output page ${number}`}
            title="Show as one thumbnail"
            onClick={onClose}
          >
            <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
              <path d="M13 7H9V3M3 9h4v4M9 7l4.5-4.5M7 9l-4.5 4.5" />
            </svg>
          </button>
        </p>
        <PerPageSelect
          label={`Images on output page ${number}`}
          value={perPage}
          disabled={disabled}
          onChange={onPerPage}
          className="min-w-0"
        />
        <button
          type="button"
          ref={drag.setActivatorNodeRef}
          {...drag.attributes}
          {...drag.listeners}
          disabled={disabled}
          aria-label={`Move output page ${number}`}
          title="Drag to move this page"
          className="cursor-grab justify-self-end select-none px-1 py-1 text-muted hover:text-ink pointer-coarse:min-h-11 pointer-coarse:px-2"
        >
          ⠿
        </button>
      </div>
    </li>
  );
}
