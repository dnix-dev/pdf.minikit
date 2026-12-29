"use client";

import { closestCenter, DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useRef } from "react";
import { layoutFor } from "@/lib/layout";
import { PHONE } from "@/lib/phone";
import { TrashIcon } from "./PreviewIcons";
import Thumbnail from "./Thumbnail";

// The strip is a column from this width up, and a row below it.
const isColumn = () => window.matchMedia("(min-width: 900px)").matches && !window.matchMedia(PHONE).matches;
const within = (value, low, high) => Math.min(Math.max(value, low), high);

/** A dragged thumbnail only moves along the strip, and not past its ends. */
function alongStrip({ transform, draggingNodeRect: item, containerNodeRect: strip }) {
  const column = isColumn();
  const keep = (value, side, size) =>
    item && strip ? within(value, strip[side] - item[side], strip[side] + strip[size] - item[side] - item[size]) : value;
  return column
    ? { ...transform, x: 0, y: keep(transform.y, "top", "height") }
    : { ...transform, x: keep(transform.x, "left", "width"), y: 0 };
}

function Item({ sheet, number, current, sortable, fileOf, options, likes, onPick, onDelete, small, writtenOnPages, total }) {
  const id = sheet[0].id;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: !sortable });
  const first = sheet[0];
  const file = fileOf(first);

  return (
    <li
      ref={setNodeRef}
      data-thumb={id}
      data-number={number}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`group relative ${small ? "w-10" : "w-20"} shrink-0 transition-transform data-[over]:scale-105 data-[over]:rounded data-[over]:bg-tint data-[over]:outline data-[over]:outline-4 data-[over]:outline-offset-2 data-[over]:outline-accent-fg scroll-my-3 scroll-mx-3 ${small ? "" : "min-[900px]:w-full"} ${isDragging ? "relative z-10 opacity-70" : ""}`}
    >
      <button title={`Go to page ${number}`}
        type="button"
        {...(sortable ? attributes : {})}
        {...(sortable ? listeners : {})}
        aria-current={current ? "page" : undefined}
        aria-label={`Page ${number}`}
        className={`relative block w-full select-none overflow-hidden rounded border border-line bg-white aria-[current]:ring-2 ${small ? "h-[50px] short:h-9 aria-[current]:border-accent aria-[current]:ring-accent [&>div]:aspect-auto [&>div]:h-full [&>div]:p-0.5" : "aria-[current]:border-accent-fg aria-[current]:ring-accent-fg"}`}
        onClick={onPick}
      >
        <Thumbnail
          item={file}
          pageNumber={first.index + 1}
          rotation={first.rotation}
          layout={{ ...layoutFor(first, options), turn: first.orientation }}
          like={likes.get(first.id)}
          place={first.place}
          stamps={first.stamps}
          photo={first}
          written={writtenOnPages && { settings: writtenOnPages, number, total }}
        />
        {/* The page number, on the thumbnail itself. */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute min-w-5 rounded px-1 text-center font-semibold ${small ? "bottom-0.5 left-1/2 -translate-x-1/2 text-[10px] leading-4" : "bottom-1 left-1 text-xs leading-5"} ${current ? "bg-accent text-on-accent" : "bg-ink/70 text-surface"}`}
        >
          {number}
        </span>
      </button>
      {onDelete && (
        <button
          type="button"
          aria-label={`Delete page ${number}`}
          title={`Delete page ${number}`}
          onClick={onDelete}
          className="absolute right-1 top-1 flex size-6 items-center justify-center rounded bg-surface text-red-600 dark:text-red-400 opacity-0 shadow-sheet hover:bg-red-600 hover:text-white focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:size-8 pointer-coarse:opacity-100"
        >
          <TrashIcon size={14} />
        </button>
      )}
    </li>
  );
}

/**
 * The pages of the preview as thumbnails: a column beside them, or a row below on narrow
 * screens. Clicking one jumps to it, and dragging one moves that page, when `sortable`.
 */
export default function PreviewStrip({ sheets, at, sortable, onPick, onMove, onDelete, small = false, tail = null, ...rest }) {
  const list = useRef(null);
  // True while a page is picked up with Space: the arrows then move that page.
  const holding = useRef(false);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    // Space picks a page up, which leaves Enter for jumping to it.
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );
  const current = sheets[at]?.[0].id;

  // Keeps the page in view visible in the strip, as the preview scrolls or the page moves.
  useEffect(() => {
    list.current.querySelector(`[data-thumb="${current}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [current, at]);

  /** Up and Down (Left and Right in the row) go to the page before or after the one in focus. */
  function onKeyDown(event) {
    if (holding.current || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const by = { ArrowUp: -1, ArrowDown: 1, ...(isColumn() ? {} : { ArrowLeft: -1, ArrowRight: 1 }) }[event.key];
    const here = event.target.closest("[data-thumb]");
    if (!by || !here) return;
    event.preventDefault();
    const index = Number(here.dataset.number) - 1 + by;
    if (index < 0 || index >= sheets.length) return;
    onPick(index);
    list.current.querySelector(`[data-number="${index + 1}"] button`)?.focus();
  }

  return (
    <DndContext
      id="preview-pages"
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[alongStrip]}
      // Only the strip scrolls when a page is held near one of its ends.
      autoScroll={{ canScroll: (element) => element === list.current }}
      onDragStart={() => (holding.current = true)}
      onDragCancel={() => (holding.current = false)}
      onDragEnd={({ active, over }) => {
        holding.current = false;
        if (over && active.id !== over.id) onMove(active.id, over.id);
      }}
    >
      <SortableContext items={sheets.map((sheet) => sheet[0].id)}>
        <ol
          ref={list}
          data-strip
          onKeyDown={onKeyDown}
          aria-label="Page thumbnails"
          // Auto margins at the two ends centre a short row without cutting off the start of a long one.
          className={`flex min-w-0 flex-1 overflow-x-auto overflow-y-hidden p-1.5 ${small ? "gap-2.5 [scrollbar-width:none] [&>:first-child]:ml-auto [&>:last-child]:mr-auto" : "gap-3 min-[900px]:w-full min-[900px]:flex-col min-[900px]:overflow-y-auto min-[900px]:overflow-x-hidden min-[900px]:px-3 min-[900px]:py-2"}`}
        >
          {sheets.map((sheet, index) => (
            <Item
              key={sheet[0].id}
              sheet={sheet}
              number={index + 1}
              current={index === at}
              sortable={sortable}
              onPick={() => onPick(index)}
              onDelete={onDelete && (() => onDelete(index))}
              small={small}
              total={sheets.length}
              {...rest}
            />
          ))}
          {tail && <li className="shrink-0">{tail}</li>}
        </ol>
      </SortableContext>
    </DndContext>
  );
}
