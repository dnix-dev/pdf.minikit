"use client";

import { closestCenter, DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useRef } from "react";
import { layoutFor } from "@/lib/layout";
import { SheetPicture } from "./SheetCard";
import Thumbnail from "./Thumbnail";

// The strip is a column from this width up, and a row below it.
const isColumn = () => window.matchMedia("(min-width: 900px)").matches;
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

function Item({ sheet, number, current, sortable, fileOf, options, likes, onPick }) {
  const id = sheet[0].id;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: !sortable });
  const first = sheet[0];
  const file = fileOf(first);
  const shared = file.kind === "image" && (sheet.length > 1 || Number(first.perPage ?? options.perPage) > 1);

  return (
    <li
      ref={setNodeRef}
      data-thumb={id}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`w-20 shrink-0 scroll-my-3 scroll-mx-3 min-[900px]:w-full ${isDragging ? "relative z-10 opacity-70" : ""}`}
    >
      <button
        type="button"
        {...(sortable ? attributes : {})}
        {...(sortable ? listeners : {})}
        aria-current={current ? "page" : undefined}
        aria-label={`Page ${number}`}
        className="block w-full select-none overflow-hidden rounded border border-[#dddbe4] bg-white aria-[current]:border-accent aria-[current]:ring-2 aria-[current]:ring-accent"
        onClick={onPick}
      >
        {shared ? (
          <SheetPicture sheet={sheet} fileOf={fileOf} options={options} likes={likes} />
        ) : (
          <Thumbnail
            item={file}
            pageNumber={first.index + 1}
            rotation={first.rotation}
            layout={{ ...layoutFor(first, options), turn: first.orientation }}
            like={likes.get(first.id)}
            place={first.place}
            stamps={first.stamps}
          />
        )}
      </button>
      <p className={`mt-1 text-center text-sm ${current ? "font-semibold text-accent" : "font-medium text-muted"}`}>{number}</p>
    </li>
  );
}

/**
 * The pages of the preview as thumbnails: a column beside them, or a row below on narrow
 * screens. Clicking one jumps to it, and dragging one moves that page, when `sortable`.
 */
export default function PreviewStrip({ sheets, at, sortable, onPick, onMove, ...rest }) {
  const list = useRef(null);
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

  return (
    <DndContext
      id="preview-pages"
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[alongStrip]}
      // Only the strip scrolls when a page is held near one of its ends.
      autoScroll={{ canScroll: (element) => element === list.current }}
      onDragEnd={({ active, over }) => over && active.id !== over.id && onMove(active.id, over.id)}
    >
      <SortableContext items={sheets.map((sheet) => sheet[0].id)}>
        <ol
          ref={list}
          data-strip
          aria-label="Page thumbnails"
          className="flex min-w-0 flex-1 gap-3 overflow-x-auto overflow-y-hidden p-1.5 min-[900px]:w-full min-[900px]:flex-col min-[900px]:overflow-y-auto min-[900px]:overflow-x-hidden min-[900px]:px-3 min-[900px]:py-2"
        >
          {sheets.map((sheet, index) => (
            <Item
              key={sheet[0].id}
              sheet={sheet}
              number={index + 1}
              current={index === at}
              sortable={sortable}
              onPick={() => onPick(index)}
              {...rest}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}
