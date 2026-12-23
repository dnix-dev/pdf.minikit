"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { findMatches, matchBox } from "@/lib/find";
import { IMAGE_ACCEPT } from "@/lib/image-types";
import { layoutFor, sheetFor } from "@/lib/layout";
import { groupPages } from "@/lib/pages";
import { placeNotice, stampNotice } from "@/lib/notices";
import { stampFromFile } from "@/lib/stamps";
import MoveTo from "./MoveTo";
import PreviewSheet from "./PreviewSheet";
import PreviewStrip from "./PreviewStrip";
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  RedoIcon,
  RotateLeftIcon,
  RotateRightIcon,
  UndoIcon,
} from "./PreviewIcons";
import ShapeSelect from "./ShapeSelect";

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
// Each row moves an image along one axis: the setting, its drag coordinate and buttons.
const PLACES = [
  ["position", "cy", { top: "Top", center: "Middle", bottom: "Bottom" }],
  ["align", "cx", { left: "Left", center: "Center", right: "Right" }],
];
const keyOf = (page) => `${page.fileId}:${page.index}`;

// The rows and columns of the alignment pad: the setting each one changes, and its names.
const ROWS = [
  ["top", "top"],
  ["center", "middle"],
  ["bottom", "bottom"],
];
const COLUMNS = [
  ["left", "left"],
  ["center", "center"],
  ["right", "right"],
];

// Room round a page in the preview, for its crop marks and the page buttons.
const PAD_Y = 30;
const padXFor = (width) => (width >= 640 ? 72 : 20);

// Buttons: bordered, on the surface. `bare` ones sit inside a bordered group.
const ctl =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded border border-control bg-surface px-3 text-sm font-medium text-ink hover:bg-tint aria-disabled:opacity-40 aria-disabled:hover:bg-surface disabled:opacity-40 disabled:hover:bg-surface pointer-coarse:min-h-11 pointer-coarse:min-w-11";
const bare =
  "inline-flex h-full min-w-10 items-center justify-center px-2 text-sm font-medium text-ink hover:bg-tint aria-disabled:opacity-40 aria-disabled:hover:bg-transparent pointer-coarse:min-w-11";
const group =
  "flex h-10 shrink-0 items-stretch divide-x divide-line overflow-hidden rounded border border-control bg-surface pointer-coarse:h-11";
const round =
  "absolute top-1/2 z-10 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-surface text-ink shadow-sheet aria-disabled:opacity-40 lg:size-12";
const heading = "font-display text-xl font-bold leading-tight text-ink";

/**
 * Nine places to put a picture: the rows are top, middle and bottom, the columns left, centre and right.
 * `cells` hold each one's name, whether it is the current place and whether it would move the picture.
 * The arrow keys move between them, and Tab goes in and out as one stop.
 */
function AlignPad({ cells, onPick }) {
  const refs = useRef([]);
  const [roving, setRoving] = useState(null);
  const pressed = cells.findIndex((cell) => cell.pressed);
  const stop = roving ?? (pressed >= 0 ? pressed : 4);

  function onKeyDown(event, index) {
    const [row, column] = [Math.floor(index / 3), index % 3];
    const next = {
      ArrowLeft: [row, column - 1],
      ArrowRight: [row, column + 1],
      ArrowUp: [row - 1, column],
      ArrowDown: [row + 1, column],
    }[event.key];
    if (!next) return;
    event.preventDefault();
    if (next[0] < 0 || next[0] > 2 || next[1] < 0 || next[1] > 2) return;
    const target = next[0] * 3 + next[1];
    setRoving(target);
    refs.current[target]?.focus();
  }

  return (
    <div role="group" aria-label="Align picture" data-pad className="grid shrink-0 grid-cols-3 rounded border border-control bg-surface p-1">
      {cells.map((cell, index) => (
        <button
          key={cell.label}
          ref={(element) => (refs.current[index] = element)}
          type="button"
          title={cell.label}
          aria-label={cell.label}
          aria-pressed={cell.pressed}
          aria-disabled={!cell.enabled}
          tabIndex={index === stop ? 0 : -1}
          className={`flex size-[26px] items-center justify-center rounded-sm outline-offset-[-2px] pointer-coarse:size-9 ${
            cell.pressed ? "bg-tint" : "hover:bg-tint aria-disabled:hover:bg-transparent"
          }`}
          onFocus={() => setRoving(index)}
          onKeyDown={(event) => onKeyDown(event, index)}
          onClick={() => cell.enabled && onPick(cell)}
        >
          {cell.pressed ? (
            <span className="size-3 rounded-[2px] bg-accent" />
          ) : (
            <span className={`size-1.5 rounded-full bg-ink ${cell.enabled ? "" : "opacity-25"}`} />
          )}
        </button>
      ))}
    </div>
  );
}

/** The size of a page before the user's rotation, plus its pdf.js page. */
async function measurePage(file, page) {
  if (file.kind === "image") {
    const bitmap = await createImageBitmap(file.file, { imageOrientation: "from-image" });
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  }
  const rendered = await file.rendered.getPage(page.index + 1);
  const { width, height } = rendered.getViewport({ scale: 1 });
  return { width, height, page: rendered };
}

/**
 * A scrolling view of `pages` in a modal, with zoom and text search.
 * `currentId` is the page in view; `onCurrent` reports when it changes.
 */
export default function PagePreview({ pages, files, layout, likes, currentId, number, note, disabled, onCurrent, canUndo, canRedo, onUndo, onRedo, onShape, onPlace, onStamps, onRotate, onMove, onMoveTo, onAddPages, problems = [], onClose }) {
  const dialog = useRef(null);
  const scroller = useRef(null);
  const findInput = useRef(null);
  const addInput = useRef(null);
  const pagesInput = useRef(null);
  const [addError, setAddError] = useState("");
  const metas = useRef(new Map());
  const texts = useRef(new Map());
  // Set while a jump is scrolling, so the scroll handler does not overrule it.
  const jumped = useRef(false);
  // The point in the middle of the view, to stay there across a zoom.
  const middle = useRef(null);
  const started = useRef(false);
  const [area, setArea] = useState(null);
  const [measured, setMeasured] = useState("");
  const [zoom, setZoom] = useState(1);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState([]);
  const [searching, setSearching] = useState(false);
  const [active, setActive] = useState(0);
  // What is being typed in the pager; null shows the page in view.
  const [typed, setTyped] = useState(null);
  // On touch screens, dragging scrolls unless this is on.
  const [moving, setMoving] = useState(false);
  // Unticked, the handles stretch width and height separately.
  const [locked, setLocked] = useState(true);
  // The added image that was pressed last, which the side panel's Image section is about.
  const [selectedStamp, setSelectedStamp] = useState(null);
  // The message about the last change, shown for a few seconds.
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const say = (text) => setNotice({ text });
  const pageOf = (id) => pages.find((page) => page.id === id);

  function rotate(id, degrees) {
    onRotate(id, degrees);
    say("Page rotated");
  }
  function place(id, next) {
    say(placeNotice(pageOf(id).place, next));
    onPlace(id, next);
  }
  function stamp(id, next) {
    say(stampNotice(pageOf(id).stamps ?? [], next));
    onStamps(id, next);
  }
  function shape(id, orientation) {
    onShape(id, orientation);
    say("Page orientation changed");
  }
  function takeBack() {
    if (!canUndo) return;
    onUndo();
    say("Change undone");
  }
  function bringBack() {
    if (!canRedo) return;
    onRedo();
    say("Change restored");
  }

  const fileOf = (page) => files.find((file) => file.id === page.fileId);
  // What is scrolled through: the pages of the output, each holding one or more of `pages`.
  const sheets = groupPages(pages, (page) => fileOf(page).kind === "image", layout.perPage);
  const holds = (id) => (sheet) => sheet.some((page) => page.id === id);
  const at = Math.max(0, sheets.findIndex(holds(currentId)));
  const current = pages.find((page) => page.id === currentId) ?? pages[0];

  /** Whether choosing a position would move the current image at all. */
  function moves(setting, dragged, value) {
    const meta = metas.current.get(keyOf(current));
    const sheet = sheets.find(holds(current.id));
    if (!meta || !sheet) return true;
    const sideways = current.rotation % 180 !== 0;
    const [width, height] = sideways ? [meta.height, meta.width] : [meta.width, meta.height];
    const shaped = layoutFor(sheet[0], layout);
    const slot = sheet.findIndex((page) => page.id === current.id);
    const where = (own) => sheetFor(width, height, true, shaped, likes.get(current.id), own, slot)?.box;
    const now = where(current.place);
    const next = where({ ...current.place, [setting]: value, [dragged]: undefined });
    return !now || !next || Math.abs(now.x - next.x) > 0.5 || Math.abs(now.y - next.y) > 0.5;
  }
  const listKey = pages.map((page) => page.id).join();
  const ready = area && measured === listKey;
  // With shared pages, a page is numbered as in the output, not by its thumbnail.
  const shared = layout.perPage > 1 || sheets.length < pages.length;
  const title = `Page ${shared ? at + 1 : number(currentId)}, from ${fileOf(current).name}`;

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
    scroller.current.focus();
    // A page is fitted inside the view less the room for its crop marks and the page buttons.
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const padX = padXFor(width);
      setArea({ width: Math.max(1, width - 2 * padX), height: Math.max(1, height - 2 * PAD_Y), padX, padY: PAD_Y });
    });
    observer.observe(scroller.current);
    return () => observer.disconnect();
  }, []);

  // Every size is needed up front, so that jumping to a page lands in the right place.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const page of pages) {
        if (cancelled) return;
        if (metas.current.has(keyOf(page))) continue;
        const meta = await measurePage(fileOf(page), page).catch(() => ({ width: 595, height: 842 }));
        metas.current.set(keyOf(page), meta);
      }
      if (!cancelled) setMeasured(listKey);
    })();
    return () => {
      cancelled = true;
    };
  }, [listKey]);

  /** The displayed sizes of a page and what is on it: at 100% the whole page fits in the view. */
  function sizeOf(sheet) {
    const shaped = layoutFor(sheet[0], layout);
    const placed = sheet.map((page, slot) => {
      const meta = metas.current.get(keyOf(page));
      const sideways = page.rotation % 180 !== 0;
      const width = sideways ? meta.height : meta.width;
      const height = sideways ? meta.width : meta.height;
      const isImage = fileOf(page).kind === "image";
      const layedOut = sheetFor(width, height, isImage, shaped, likes.get(page.id), page.place, slot);
      const whole = { x: 0, y: 0, width, height };
      // How wide an image is before the user resizes it.
      const fitted = isImage ? sheetFor(width, height, true, shaped, likes.get(page.id), undefined, slot).box : null;
      return { page, meta, layedOut, fitted, size: layedOut?.page ?? [width, height], box: layedOut?.box ?? whole };
    });
    const [pageWidth, pageHeight] = placed[0].size;
    const scale = Math.min(area.width / pageWidth, area.height / pageHeight) * zoom;
    const pixels = (value) => Math.floor(value * scale);
    const onScreen = (rect) => ({
      left: pixels(rect.x),
      top: pixels(pageHeight - rect.y - rect.height),
      width: pixels(rect.width),
      height: pixels(rect.height),
    });
    const frame = { width: pixels(pageWidth), height: pixels(pageHeight) };
    return {
      frame,
      items: placed.map(({ page, meta, layedOut, fitted, box }) => ({
        page,
        meta,
        fitted: fitted && { width: fitted.width * scale, height: fitted.height * scale },
        box: layedOut ? onScreen(box) : { left: 0, top: 0, ...frame },
        cell: layedOut?.cell ? onScreen(layedOut.cell) : { left: 0, top: 0, ...frame },
        // Where the margin starts, for the guide lines.
        area: layedOut?.area ? onScreen(layedOut.area) : { left: 0, top: 0, ...frame },
      })),
    };
  }

  const elementOf = (id) => scroller.current.querySelector(`[data-page="${sheets.find(holds(id))[0].id}"]`);

  function scrollTo(top, left = scroller.current.scrollLeft) {
    const view = scroller.current;
    const before = [view.scrollTop, view.scrollLeft];
    view.scrollTop = top;
    view.scrollLeft = left;
    if (view.scrollTop !== before[0] || view.scrollLeft !== before[1]) jumped.current = true;
  }

  function goTo(index) {
    const sheet = sheets[index];
    if (!sheet || !ready) return;
    scrollTo(elementOf(sheet[0].id).offsetTop - area.padY);
    if (!holds(currentId)(sheet)) onCurrent(sheet[0].id);
  }

  function onScroll() {
    if (jumped.current) {
      jumped.current = false;
      return;
    }
    if (!ready) return;
    const view = scroller.current;
    const top = view.scrollTop;
    const bottom = top + view.clientHeight;
    let best;
    let most = 0;
    for (const element of view.querySelectorAll("[data-page]")) {
      const seen = Math.min(bottom, element.offsetTop + element.offsetHeight) - Math.max(top, element.offsetTop);
      const share = seen / Math.min(element.offsetHeight, view.clientHeight);
      if (share > most + 0.01) [best, most] = [element.dataset.page, share];
    }
    // A page that holds the current image keeps it, rather than jumping to its first.
    if (best && best !== sheets[at][0].id) onCurrent(best);
  }

  function move(fromId, toId) {
    onMove(fromId, toId);
    onCurrent(fromId);
    say("Page moved");
  }
  function send(position) {
    onMoveTo(currentId, position);
    say("Page moved");
  }
  // A new order, from a move or its undo, takes the view with the page it was on.
  useLayoutEffect(() => {
    if (ready && started.current) scrollTo(elementOf(currentId).offsetTop - area.padY);
  }, [ready, listKey]);

  // Opens at the page that was asked for.
  useLayoutEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    scrollTo(elementOf(currentId).offsetTop - area.padY);
  }, [ready]);

  // A resized window resizes the pages, so the page in view is brought back.
  useLayoutEffect(() => {
    if (ready && started.current) scrollTo(elementOf(currentId).offsetTop - area.padY);
  }, [area]);

  function changeZoom(next) {
    if (next === undefined || next === zoom) return;
    const view = scroller.current;
    middle.current = [
      (view.scrollTop + view.clientHeight / 2) / view.scrollHeight,
      (view.scrollLeft + view.clientWidth / 2) / view.scrollWidth,
    ];
    setZoom(next);
  }
  const zoomIn = () => changeZoom(ZOOMS.find((step) => step > zoom));
  const zoomOut = () => changeZoom(ZOOMS.findLast((step) => step < zoom));

  useLayoutEffect(() => {
    if (!middle.current) return;
    const view = scroller.current;
    const [y, x] = middle.current;
    middle.current = null;
    scrollTo(y * view.scrollHeight - view.clientHeight / 2, x * view.scrollWidth - view.clientWidth / 2);
  }, [zoom]);

  // Searches the text of every PDF page. Images and scans have none.
  useEffect(() => {
    let cancelled = false;
    setMatches([]);
    setActive(0);
    if (!query || !ready) {
      setSearching(false);
      return;
    }
    setSearching(true);
    const context = document.createElement("canvas").getContext("2d");
    context.font = "100px sans-serif";
    const measure = (text) => context.measureText(text).width;
    (async () => {
      const found = [];
      for (const page of pages) {
        const meta = metas.current.get(keyOf(page));
        if (!meta.page) continue;
        if (!texts.current.has(keyOf(page))) {
          const content = await meta.page.getTextContent().catch(() => ({ items: [] }));
          texts.current.set(keyOf(page), content.items.filter((item) => "str" in item));
        }
        if (cancelled) return;
        for (const parts of findMatches(texts.current.get(keyOf(page)), query)) {
          found.push({ key: found.length, pageId: page.id, boxes: parts.map((part) => matchBox(part, measure)) });
        }
      }
      setMatches(found);
      setSearching(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [query, listKey, ready]);

  // Brings the current match into view.
  useEffect(() => {
    const match = matches[active];
    if (!match) return;
    if (match.pageId !== currentId) onCurrent(match.pageId);
    // Waits a frame for the highlight to be on the page.
    const frame = requestAnimationFrame(() => {
      const view = scroller.current;
      const mark = view.querySelector('[data-mark="active"]');
      if (!mark) return;
      const from = view.getBoundingClientRect();
      const to = mark.getBoundingClientRect();
      scrollTo(
        view.scrollTop + to.top - from.top - view.clientHeight / 2,
        view.scrollLeft + to.left - from.left - view.clientWidth / 2,
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [matches, active]);

  function jump() {
    const wanted = Number.parseInt(typed, 10);
    if (wanted) goTo(Math.min(sheets.length, Math.max(1, wanted)) - 1);
    setTyped(null);
  }

  async function addImage(picked) {
    setAddError("");
    const meta = metas.current.get(keyOf(current));
    try {
      const added = await stampFromFile(picked, meta.page, current.rotation);
      stamp(current.id, [...(current.stamps ?? []), added]);
      setSelectedStamp(added.id);
    } catch {
      setAddError(`${picked.name}: this image could not be read.`);
    }
  }

  const step = (by) => matches.length > 0 && setActive((active + by + matches.length) % matches.length);

  const noMatches = Boolean(query) && !searching && matches.length === 0;

  function onKeyDown(event) {
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && key === "f") {
      event.preventDefault();
      findInput.current.focus();
      findInput.current.select();
      return;
    }
    // The find box and pager keep their own undo.
    const typing = event.target.tagName === "INPUT" && event.target.type !== "checkbox";
    if ((event.ctrlKey || event.metaKey) && (key === "z" || key === "y") && !typing) {
      event.preventDefault();
      if (key === "y" || event.shiftKey) bringBack();
      else takeBack();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || event.target.tagName === "INPUT") return;
    // In the thumbnails the arrows move a page that was picked up, or scroll them.
    if (key.startsWith("arrow") && event.target.closest("[data-strip], [data-pad]")) return;
    const view = scroller.current;
    // A zoomed page is panned with the side arrows; otherwise they change page.
    const pans = view.scrollWidth > view.clientWidth;
    if (key === "arrowleft" && !pans) goTo(at - 1);
    else if (key === "arrowright" && !pans) goTo(at + 1);
    else if (key === "+" || key === "=") zoomIn();
    else if (key === "-") zoomOut();
    else if (key === "0") changeZoom(1);
    else if (key === "r" && !disabled) rotate(currentId, event.shiftKey ? -90 : 90);
    else if ((key === "arrowup" || key === "arrowdown") && event.target !== view) {
      view.scrollBy({ top: key === "arrowup" ? -60 : 60 });
    } else return;
    event.preventDefault();
  }

  // aria-disabled keeps focus on a button that reaches its limit, so the keys still work.
  const button = (label, content, enabled, onClick, className = ctl) => (
    <button type="button" className={className} aria-label={label} title={label} aria-disabled={!enabled} onClick={enabled ? onClick : undefined}>
      {content}
    </button>
  );

  const isImage = fileOf(current).kind === "image";
  const isPdf = fileOf(current).kind === "pdf";
  const stamps = current.stamps ?? [];
  const picked = isPdf ? stamps.find((added) => added.id === selectedStamp) : undefined;
  const pageNumber = shared ? at + 1 : number(currentId);
  // This page's own choice, named so it does not hide the place() function.
  const own = current.place;
  const chosenOf = (setting, dragged) => own?.[setting] ?? (own?.[dragged] === undefined ? layout[setting] : null);
  const [chosenRow, chosenColumn] = [chosenOf("position", "cy"), chosenOf("align", "cx")];
  // A place is open when it would move the picture along either axis.
  const cells = ROWS.flatMap(([row, rowName]) =>
    COLUMNS.map(([column, columnName]) => ({
      row,
      column,
      label: `Align ${rowName} ${columnName}`,
      pressed: isImage && chosenRow === row && chosenColumn === column,
      enabled: !disabled && isImage && (moves("position", "cy", row) || moves("align", "cx", column)),
    })),
  );
  // One click is one change: both axes are set together, and a resize is kept.
  const alignTo = ({ row, column }) => place(currentId, { ...own, position: row, cy: undefined, align: column, cx: undefined });
  function removePicked() {
    stamp(current.id, stamps.filter((added) => added.id !== picked.id));
    setSelectedStamp(null);
  }
  const keepRatio = (
    <label className="flex items-center gap-2.5 text-sm text-ink pointer-coarse:min-h-11">
      <input type="checkbox" className="size-5 accent-accent" checked={locked} onChange={(event) => setLocked(event.target.checked)} />
      Keep ratio
    </label>
  );
  const count = `${sheets.length} ${sheets.length === 1 ? "page" : "pages"}`;

  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onClose={onClose}
      onKeyDown={onKeyDown}
      // Only the backdrop reports the dialog itself as the target.
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      className="m-auto h-[calc(100dvh-1.5rem)] max-h-none w-[calc(100vw-1.5rem)] max-w-[110rem] overflow-hidden rounded-[10px] bg-page p-0 text-ink shadow-sheet backdrop:bg-black/60 lg:h-[calc(100dvh-3rem)] lg:w-[calc(100vw-3rem)]"
    >
      <div className="relative flex h-full flex-col">
        <header className="flex min-h-16 shrink-0 flex-wrap items-center gap-x-2 gap-y-2 border-b border-line px-3 py-2 min-[900px]:gap-x-3 min-[900px]:px-5">
          <p className="order-1 mr-auto flex min-w-0 items-baseline gap-3 min-[900px]:order-none" title={title}>
            <span className="font-display text-2xl font-bold leading-none">Preview</span>
            <span className="truncate text-sm text-muted">
              {count}
              {note && ` · ${note}`}
            </span>
          </p>
          <div className={`${group} order-2 min-[900px]:order-none`}>
            {button("Undo", <UndoIcon />, canUndo, takeBack, bare)}
            {button("Redo", <RedoIcon />, canRedo, bringBack, bare)}
          </div>
          <div className="order-4 flex h-10 min-w-32 flex-1 items-center rounded border border-control bg-surface pl-3 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent min-[900px]:order-none min-[900px]:w-64 min-[900px]:flex-none pointer-coarse:h-11">
            <input
              ref={findInput}
              type="search"
              aria-label="Find in pages"
              placeholder="Find in pages"
              className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted lg:text-sm"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                step(event.shiftKey ? -1 : 1);
              }}
            />
            <span
              role="status"
              title={noMatches ? "Images and scanned pages have no searchable text." : undefined}
              className="shrink-0 whitespace-nowrap px-1 text-xs font-medium text-muted"
            >
              {!query || !ready ? "" : searching ? "…" : noMatches ? "0 found" : `${active + 1} / ${matches.length}`}
            </span>
            {button("Previous match", <ChevronUpIcon />, matches.length > 0, () => step(-1), `${bare} h-full`)}
            {button("Next match", <ChevronDownIcon />, matches.length > 0, () => step(1), `${bare} h-full`)}
          </div>
          <div className={`${group} order-5 min-[900px]:order-none`}>
            {button("Zoom out", "−", zoom > ZOOMS[0], zoomOut, bare)}
            <span className="flex min-w-14 items-center justify-center text-sm font-medium">{Math.round(zoom * 100)}%</span>
            {button("Zoom in", "+", zoom < ZOOMS.at(-1), zoomIn, bare)}
            <button type="button" className={`${bare} px-3`} aria-label="Fit page" title="Fit page" onClick={() => changeZoom(1)}>
              Fit
            </button>
          </div>
          <button
            type="button"
            className="order-3 inline-flex h-10 items-center justify-center rounded bg-ink px-5 text-sm font-semibold text-surface hover:opacity-90 min-[900px]:order-none pointer-coarse:min-h-11"
            onClick={() => dialog.current.close()}
          >
            Done
          </button>
        </header>

        {[addError, ...problems].filter(Boolean).length > 0 && (
          <div className="flex shrink-0 flex-col items-center gap-1.5 px-4 pt-2">
            {[addError, ...problems].filter(Boolean).map((text) => (
              <p key={text} role="alert" className="w-fit max-w-full rounded bg-surface px-3 py-1.5 text-center text-sm text-red-700 shadow-sheet dark:text-red-400">
                {text}
              </p>
            ))}
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto min-[900px]:grid min-[900px]:grid-cols-[128px_minmax(0,1fr)_264px] min-[900px]:overflow-hidden">
          <div className="flex shrink-0 items-center gap-2 border-b border-line px-2 min-[900px]:min-h-0 min-[900px]:flex-col min-[900px]:items-stretch min-[900px]:gap-0 min-[900px]:border-b-0 min-[900px]:border-r min-[900px]:px-0">
            <PreviewStrip
              sheets={sheets}
              at={at}
              sortable={Boolean(onMove) && !disabled}
              fileOf={fileOf}
              options={layout}
              likes={likes}
              onPick={goTo}
              onMove={move}
            />
            {onAddPages && (
              <button
                type="button"
                className="shrink-0 whitespace-nowrap rounded border border-dashed border-control px-3 py-2.5 text-sm font-medium text-ink hover:bg-tint disabled:opacity-40 min-[900px]:m-3 pointer-coarse:min-h-11"
                disabled={disabled || !ready}
                title="Add PDF or image pages after this one"
                onClick={() => pagesInput.current.click()}
              >
                + Add pages
              </button>
            )}
          </div>

          <div className="flex h-[min(72dvh,42rem)] min-w-0 shrink-0 flex-col min-[900px]:h-auto min-[900px]:min-h-0 min-[900px]:shrink">
            <div className="relative flex min-h-0 flex-1">
              <div
                ref={scroller}
                tabIndex={0}
                aria-label="Pages"
                onScroll={onScroll}
                // A press anywhere but on an added image lets go of the one that was picked.
                onPointerDown={(event) => !event.target.closest("[data-stamp]") && setSelectedStamp(null)}
                className="relative min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain outline-offset-[-2px] focus-visible:outline-offset-[-2px] [scrollbar-gutter:stable]"
              >
                {ready ? (
                  <div className="flex w-max min-w-full flex-col items-center gap-14" style={{ padding: `${area.padY}px ${area.padX}px` }}>
                    {sheets.map((sheet, index) => (
                      <PreviewSheet
                        key={sheet[0].id}
                        id={sheet[0].id}
                        label={
                          sheet.length > 1
                            ? `Page ${index + 1}, ${sheet.length} images`
                            : `Page ${shared ? index + 1 : number(sheet[0].id)}, from ${fileOf(sheet[0]).name}`
                        }
                        {...sizeOf(sheet)}
                        fileOf={fileOf}
                        chosen={currentId}
                        onChoose={(id) => id !== currentId && onCurrent(id)}
                        movable={!disabled}
                        touchMoving={moving}
                        free={!locked}
                        onPlace={place}
                        onStamps={stamp}
                        selectedStamp={selectedStamp}
                        onSelectStamp={setSelectedStamp}
                        scroller={scroller}
                        marks={matches
                          .map((match, i) => ({ ...match, active: i === active }))
                          .filter((match) => match.pageId === sheet[0].id)}
                      />
                    ))}
                  </div>
                ) : (
                  <p role="status" className="p-4 text-center text-sm">
                    Loading…
                  </p>
                )}
              </div>
              {button("Previous page", <ChevronLeftIcon size={22} />, at > 0, () => goTo(at - 1), `${round} left-2 min-[900px]:left-4`)}
              {button("Next page", <ChevronRightIcon size={22} />, at < sheets.length - 1, () => goTo(at + 1), `${round} right-5 min-[900px]:right-6`)}
            </div>
            <label className="flex h-14 shrink-0 items-center justify-center gap-2 whitespace-nowrap text-sm font-medium">
              Page
              <input
                type="text"
                inputMode="numeric"
                aria-label="Go to page"
                className="h-10 w-16 rounded border border-control bg-surface px-1 text-center text-base text-ink lg:text-sm pointer-coarse:h-11"
                value={typed ?? at + 1}
                onFocus={(event) => event.target.select()}
                onChange={(event) => setTyped(event.target.value)}
                onBlur={jump}
                onKeyDown={(event) => event.key === "Enter" && jump()}
              />
              of {sheets.length}
            </label>
          </div>

          <aside
            aria-label="Page tools"
            className="flex min-h-0 shrink-0 flex-col px-3 pb-3 min-[900px]:p-4"
          >
            <div className="relative flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 overflow-y-auto rounded bg-surface p-4">
                {isImage && (
                  <>
                    <section aria-labelledby="preview-picture">
                      <h2 id="preview-picture" className={heading}>
                        Picture
                      </h2>
                      <div className="mt-3 flex items-start gap-4">
                        <AlignPad cells={cells} onPick={alignTo} />
                        <div className="flex min-w-0 flex-col gap-3 pt-1">
                          {keepRatio}
                          <button
                            type="button"
                            className="inline-flex items-center gap-2 text-left text-sm font-medium text-ink disabled:text-muted disabled:opacity-70 pointer-coarse:min-h-11"
                            aria-label="Reset position"
                            title="Reset position"
                            disabled={disabled || !current.place}
                            onClick={() => place(currentId)}
                          >
                            <RotateLeftIcon size={16} />
                            Reset
                          </button>
                        </div>
                      </div>
                      <div className="mt-3 hidden pointer-coarse:block">
                        <button type="button" className={`${ctl} w-full`} aria-pressed={moving} onClick={() => setMoving(!moving)}>
                          Move image
                        </button>
                      </div>
                    </section>
                    <hr className="my-4 border-line" />
                  </>
                )}
                {picked && (
                  <>
                    <section aria-labelledby="preview-image">
                      <h2 id="preview-image" className={heading}>
                        Image
                      </h2>
                      <div className="mt-3">{keepRatio}</div>
                      <div className="mt-3 flex flex-col gap-2">
                        <button type="button" className={`${ctl} w-full`} disabled={disabled} onClick={removePicked}>
                          Remove image
                        </button>
                        <button type="button" className={`${ctl} w-full`} disabled={disabled || !ready} onClick={() => addInput.current.click()}>
                          Add another image
                        </button>
                      </div>
                    </section>
                    <hr className="my-4 border-line" />
                  </>
                )}
                <section aria-labelledby="preview-page" className="flex flex-col gap-3">
                  <h2 id="preview-page" className={heading}>
                    Page {pageNumber}
                  </h2>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" className={ctl} aria-label="Rotate left" title="Rotate left" disabled={disabled} onClick={() => rotate(currentId, -90)}>
                      <RotateLeftIcon size={16} />
                      Left
                    </button>
                    <button type="button" className={ctl} aria-label="Rotate right" title="Rotate right" disabled={disabled} onClick={() => rotate(currentId, 90)}>
                      <RotateRightIcon size={16} />
                      Right
                    </button>
                  </div>
                  <ShapeSelect stacked value={sheets[at][0].orientation ?? ""} disabled={disabled} onChange={(orientation) => shape(currentId, orientation)} />
                  {onMoveTo && sheets.length > 1 && <MoveTo stacked total={sheets.length} disabled={disabled} className={ctl} onMove={send} />}
                </section>
                {isPdf && !picked && (
                  <>
                    <hr className="my-4 border-line" />
                    <button
                      type="button"
                      className={`${ctl} w-full font-semibold`}
                      disabled={disabled || !ready}
                      title="Add an image on top of this PDF page"
                      onClick={() => addInput.current.click()}
                    >
                      Add image
                    </button>
                  </>
                )}
              </div>
            </div>
          </aside>
        </div>

        <input
          ref={pagesInput}
          type="file"
          multiple
          hidden
          data-testid="preview-pages-input"
          accept={`application/pdf,${IMAGE_ACCEPT}`}
          onChange={(event) => {
            const files = Array.from(event.target.files);
            event.target.value = "";
            if (!files.length) return;
            // After the last page of the output page being looked at.
            const holding = sheets[at];
            say(`Adding ${files.length === 1 ? files[0].name : `${files.length} files`} after page ${number(holding[holding.length - 1].id)}.`);
            onAddPages(files, holding[holding.length - 1].id);
          }}
        />
        <input
          ref={addInput}
          type="file"
          hidden
          data-testid="stamp-input"
          accept={IMAGE_ACCEPT}
          onChange={(event) => {
            if (event.target.files[0]) addImage(event.target.files[0]);
            event.target.value = "";
          }}
        />

        {/* Always present, so that screen readers hear each new message. */}
        <div role="status" className="pointer-events-none absolute inset-x-0 bottom-20 flex justify-center">
          {notice && (
            <p className="pointer-events-auto flex items-center gap-3 rounded bg-ink px-4 py-2 text-sm text-surface shadow-sheet">
              {notice.text}
              {canUndo && notice.text !== "Change undone" && (
                <button type="button" className="font-medium underline pointer-coarse:min-h-11" onClick={takeBack}>
                  Undo
                </button>
              )}
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}
