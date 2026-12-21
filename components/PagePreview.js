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
import ShapeSelect from "./ShapeSelect";

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
// Each row moves an image along one axis: the setting, its drag coordinate and buttons.
const PLACES = [
  ["position", "cy", { top: "Top", center: "Middle", bottom: "Bottom" }],
  ["align", "cx", { left: "Left", center: "Center", right: "Right" }],
];
const keyOf = (page) => `${page.fileId}:${page.index}`;

const tool =
  "rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm hover:border-stone-500 disabled:opacity-40 aria-disabled:opacity-40 pointer-coarse:min-h-11 pointer-coarse:min-w-11 dark:border-stone-700 dark:bg-stone-900";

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
export default function PagePreview({ pages, files, layout, likes, currentId, number, note, disabled, onCurrent, canUndo, canRedo, onUndo, onRedo, onShape, onPlace, onStamps, onRotate, onMove, onMoveTo, onClose }) {
  const dialog = useRef(null);
  const scroller = useRef(null);
  const findInput = useRef(null);
  const addInput = useRef(null);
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
  // On compact screens, the tools other than paging and zoom show only when asked for.
  const [tools, setTools] = useState(false);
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
  const listKey = pages.map((page) => page.id).join();
  const ready = area && measured === listKey;
  // With shared pages, a page is numbered as in the output, not by its thumbnail.
  const shared = layout.perPage > 1 || sheets.length < pages.length;
  const title = `Page ${shared ? at + 1 : number(currentId)}, from ${fileOf(current).name}`;

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
    scroller.current.focus();
    const observer = new ResizeObserver(([entry]) =>
      setArea({ width: entry.contentRect.width, height: entry.contentRect.height }),
    );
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
    scrollTo(elementOf(sheet[0].id).offsetTop - 8);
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
    if (ready && started.current) scrollTo(elementOf(currentId).offsetTop - 8);
  }, [ready, listKey]);

  // Opens at the page that was asked for.
  useLayoutEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    scrollTo(elementOf(currentId).offsetTop - 8);
  }, [ready]);

  // A resized window resizes the pages, so the page in view is brought back.
  useLayoutEffect(() => {
    if (ready && started.current) scrollTo(elementOf(currentId).offsetTop - 8);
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
      setTools(true);
      // Waits for the box to be shown.
      requestAnimationFrame(() => findInput.current.select());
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
    if (key.startsWith("arrow") && event.target.closest("[data-strip]")) return;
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
  const button = (label, content, enabled, onClick) => (
    <button type="button" className={tool} aria-label={label} title={label} aria-disabled={!enabled} onClick={onClick}>
      {content}
    </button>
  );

  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onClose={onClose}
      onKeyDown={onKeyDown}
      // Only the backdrop reports the dialog itself as the target.
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      className="m-auto h-[92dvh] w-[min(64rem,94vw)] max-w-none rounded-lg bg-stone-50 text-stone-900 backdrop:bg-black/70 compact:h-dvh compact:max-h-none compact:w-screen compact:rounded-none dark:bg-stone-900 dark:text-stone-100"
    >
      <div className="relative flex h-full flex-col gap-3 p-4 compact:gap-2 compact:p-2">
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-sm font-medium">
            {title}
            {note && <span className="font-normal text-stone-600 dark:text-stone-400"> · {note}</span>}
          </p>
          <button type="button" className={tool} onClick={() => dialog.current.close()}>
            Done
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
          <div className="flex items-center gap-2">
            {button("Previous page", "‹", at > 0, () => goTo(at - 1))}
            <input
              type="text"
              inputMode="numeric"
              aria-label="Go to page"
              className="w-14 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-center text-base lg:text-sm dark:border-stone-700 dark:bg-stone-900"
              value={typed ?? at + 1}
              onFocus={(event) => event.target.select()}
              onChange={(event) => setTyped(event.target.value)}
              onBlur={jump}
              onKeyDown={(event) => event.key === "Enter" && jump()}
            />
            <span className="text-sm">of {sheets.length}</span>
            {button("Next page", "›", at < sheets.length - 1, () => goTo(at + 1))}
          </div>
          <div className="flex items-center gap-2">
            {button("Zoom out", "−", zoom > ZOOMS[0], zoomOut)}
            {button("Fit page", `${Math.round(zoom * 100)}%`, true, () => changeZoom(1))}
            {button("Zoom in", "+", zoom < ZOOMS.at(-1), zoomIn)}
          </div>
          <button type="button" className={`${tool} hidden compact:block`} aria-expanded={tools} onClick={() => setTools(!tools)}>
            Tools
          </button>
          <div
            className={`contents ${
              tools ? "compact:flex compact:max-h-[35dvh] compact:w-full compact:flex-wrap compact:justify-center compact:gap-2 compact:overflow-y-auto" : "compact:hidden"
            }`}
          >
            {onMoveTo && sheets.length > 1 && (
              <MoveTo total={sheets.length} disabled={disabled} className={tool} onMove={send} />
            )}
            <div className="flex gap-2">
              {button("Undo", "Undo", canUndo, takeBack)}
              {button("Redo", "Redo", canRedo, bringBack)}
            </div>
            {pages.some((page) => fileOf(page).kind === "image") && (
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  className={`${tool} hidden aria-pressed:border-stone-900 aria-pressed:font-medium pointer-coarse:block dark:aria-pressed:border-stone-100`}
                  aria-pressed={moving}
                  disabled={fileOf(current).kind !== "image"}
                  onClick={() => setMoving(!moving)}
                >
                  Move image
                </button>
                {PLACES.map(([setting, dragged, choices]) => {
                  const { place } = current;
                  const image = fileOf(current).kind === "image";
                  const chosen = place?.[setting] ?? (place?.[dragged] === undefined ? layout[setting] : null);
                  return (
                    <div key={setting} className="flex gap-1">
                      {Object.entries(choices).map(([value, text]) => (
                        <button
                          key={value}
                          type="button"
                          className={`${tool} aria-pressed:border-stone-900 aria-pressed:font-medium dark:aria-pressed:border-stone-100`}
                          aria-pressed={image && chosen === value}
                          disabled={disabled || !image}
                          // Only this axis changes; a resize and the other axis are kept.
                          onClick={() => place(currentId, { ...place, [setting]: value, [dragged]: undefined })}
                        >
                          {text}
                        </button>
                      ))}
                    </div>
                  );
                })}
                <button type="button" className={tool} disabled={disabled || !current.place} onClick={() => place(currentId)}>
                  Reset position
                </button>
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                className={tool}
                disabled={disabled || !ready || fileOf(current).kind !== "pdf"}
                title="Add an image on top of this PDF page"
                onClick={() => addInput.current.click()}
              >
                Add image
              </button>
              <label className="flex items-center gap-2 text-sm pointer-coarse:min-h-11">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={locked}
                  onChange={(event) => setLocked(event.target.checked)}
                />
                Keep proportions
              </label>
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
            </div>
            <div className="flex gap-2">
              <button type="button" className={tool} disabled={disabled} onClick={() => rotate(currentId, -90)}>
                Rotate left
              </button>
              <button type="button" className={tool} disabled={disabled} onClick={() => rotate(currentId, 90)}>
                Rotate right
              </button>
            </div>
            <ShapeSelect
              value={sheets[at][0].orientation ?? ""}
              disabled={disabled}
              onChange={(orientation) => shape(currentId, orientation)}
            />
            <div className="flex items-center gap-2">
              <input
                ref={findInput}
                type="search"
                aria-label="Find in pages"
                placeholder="Find"
                className="w-40 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-base lg:text-sm dark:border-stone-700 dark:bg-stone-900"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  step(event.shiftKey ? -1 : 1);
                }}
              />
              {/* Always takes its space, so the pages do not resize when a search starts. */}
              <span
                role="status"
                title={noMatches ? "Images and scanned pages have no searchable text." : undefined}
                className="min-w-14 text-center text-sm whitespace-nowrap text-stone-600 dark:text-stone-400"
              >
                {!query || !ready ? "" : searching ? "…" : noMatches ? "0 found" : `${active + 1} / ${matches.length}`}
              </span>
              {button("Previous match", "↑", matches.length > 0, () => step(-1))}
              {button("Next match", "↓", matches.length > 0, () => step(1))}
            </div>
          </div>
        </div>
        {addError && (
          <p role="alert" className="text-center text-sm text-red-700 dark:text-red-400">
            {addError}
          </p>
        )}

        <div className="flex min-h-0 flex-1 flex-col-reverse gap-3 sm:flex-row">
          {sheets.length > 1 && (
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
          )}
          <div
            ref={scroller}
            tabIndex={0}
            aria-label="Pages"
            onScroll={onScroll}
            className="relative min-h-0 flex-1 overflow-auto overscroll-contain rounded bg-stone-200 [scrollbar-gutter:stable] dark:bg-stone-950"
          >
            {ready ? (
              <div className="flex w-max min-w-full flex-col items-center gap-4 py-2">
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
                    chosen={sheet.length > 1 ? currentId : null}
                    onChoose={(id) => id !== currentId && onCurrent(id)}
                    movable={!disabled}
                    touchMoving={moving}
                    free={!locked}
                    onPlace={place}
                    onStamps={stamp}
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
        </div>

        {/* Always present, so that screen readers hear each new message. */}
        <div role="status" className="pointer-events-none absolute inset-x-0 bottom-7 flex justify-center">
          {notice && (
            <p className="pointer-events-auto flex items-center gap-3 rounded-lg bg-stone-900 px-4 py-2 text-sm text-white shadow-lg dark:bg-stone-100 dark:text-stone-900">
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
