"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { findMatches, matchBox } from "@/lib/find";
import { IMAGE_ACCEPT } from "@/lib/image-types";
import { FILE_ACCEPT } from "@/lib/load-file";
import { layoutFor, marginOf, sheetFor } from "@/lib/layout";
import { PHONE } from "@/lib/phone";
import { groupPages } from "@/lib/pages";
import { placeNotice, stampNotice } from "@/lib/notices";
import { alignedStamp, canRestack, fanOut, framedStamp, frameFor, pictureViewport, blankPicture, restack, stampForPicture, transferredStamp, turnedPicture, stampFromFile, stampSpare, sizedStamp, turnedStamp } from "@/lib/stamps";
import Dropdown from "./Dropdown";
import BottomSheet from "./BottomSheet";
import MoveImagePopover from "./MoveImagePopover";
import MoveSheet from "./MoveSheet";
import MoveTo from "./MoveTo";
import PreviewSheet from "./PreviewSheet";
import TransformControls from "./TransformControls";
import { flipPicture, flipStamp, liftedPicture, pictureAngle, stampAngle, turnPicture, turnStampTo } from "@/lib/picture-edit";
import PreviewStrip from "./PreviewStrip";
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  CloseIcon,
  HashIcon,
  LayoutIcon,
  SearchIcon,
  ExitFullscreenIcon,
  FullscreenIcon,
  HideUiIcon,
  ImagePlusIcon,
  RedoIcon,
  RotateLeftIcon,
  RotateRightIcon,
  ToBackIcon,
  ToFrontIcon,
  TrashIcon,
  UndoIcon,
} from "./PreviewIcons";
import ShapeSelect from "./ShapeSelect";
import { newId } from "@/lib/ids";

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
// Full screen gives the page the whole view; the toolbar lies over it, so Fit leaves its room at the top.
const PAD_Y_FULL = 56;
// A phone has less to spare, and in full screen a bar above the page and a pill below it.
const PAD_Y_PHONE = 16;
const PAD_Y_PHONE_FULL = 64;
const padXFor = (width) => (width >= 640 ? 72 : 20);

// Buttons: bordered, on the surface. `bare` ones sit inside a bordered group.
const ctl =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded border border-control bg-surface px-3 text-sm font-medium text-ink hover:bg-tint aria-disabled:opacity-40 aria-disabled:hover:bg-surface disabled:opacity-40 disabled:hover:bg-surface pointer-coarse:min-h-11 pointer-coarse:min-w-11";
const bare =
  "inline-flex h-full min-w-10 items-center justify-center px-2 text-sm font-medium text-ink hover:bg-tint aria-disabled:opacity-40 aria-disabled:hover:bg-transparent pointer-coarse:min-w-11";
const group =
  "flex h-10 shrink-0 items-stretch divide-x divide-line overflow-hidden rounded border border-control bg-surface pointer-coarse:h-11";
// The buttons of the full screen toolbar: no borders of their own.
const tool =
  "inline-flex h-9 min-w-9 items-center justify-center rounded px-2 text-sm font-medium text-ink hover:bg-tint aria-disabled:opacity-40 aria-disabled:hover:bg-transparent pointer-coarse:h-11 pointer-coarse:min-w-11";
const round =
  "absolute top-1/2 z-10 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-surface text-ink shadow-sheet aria-disabled:opacity-40 lg:size-12";
const heading = "font-display text-xl font-bold leading-tight text-ink";
// The rotate buttons under the page number.
const turn =
  "flex h-10 items-center justify-center rounded-md bg-tint text-ink transition-colors duration-150 hover:bg-well/60 disabled:opacity-40 pointer-coarse:h-11";

// The actions under an image's controls.
const tile =
  "flex min-w-0 flex-col items-center justify-center gap-2 rounded-lg py-2.5 text-[13px] font-medium text-ink hover:bg-tint aria-expanded:bg-tint disabled:opacity-40 disabled:hover:bg-transparent";

/**
 * Nine places to put a picture: the rows are top, middle and bottom, the columns left, centre and right.
 * `cells` hold each one's name, whether it is the current place and whether it would move the picture.
 * The arrow keys move between them, and Tab goes in and out as one stop.
 */
function AlignPad({ cells, columns, onPick }) {
  const refs = useRef([]);
  const [roving, setRoving] = useState(null);
  const pressed = cells.findIndex((cell) => cell.pressed);
  const stop = Math.min(roving ?? (pressed >= 0 ? pressed : Math.floor(cells.length / 2)), cells.length - 1);

  function onKeyDown(event, index) {
    const rows = cells.length / columns;
    const [row, column] = [Math.floor(index / columns), index % columns];
    const next = {
      ArrowLeft: [row, column - 1],
      ArrowRight: [row, column + 1],
      ArrowUp: [row - 1, column],
      ArrowDown: [row + 1, column],
    }[event.key];
    if (!next) return;
    event.preventDefault();
    if (next[0] < 0 || next[0] >= rows || next[1] < 0 || next[1] >= columns) return;
    const target = next[0] * columns + next[1];
    setRoving(target);
    refs.current[target]?.focus();
  }

  return (
    <div role="group" aria-label="Align picture" data-pad style={{ gridTemplateColumns: `repeat(${columns}, auto)` }} className="grid w-fit shrink-0 rounded border border-control bg-surface p-1">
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
          className={`flex size-[26px] items-center justify-center rounded-sm outline-offset-[-2px] pointer-coarse:size-9 phone:size-10 ${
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
export default function PagePreview({ pages: kept, files, layout, likes, currentId, number, note, disabled, onCurrent, canUndo, canRedo, onUndo, onRedo, onShape, onPlace, onStamps, onMoveStamp, onMovePicture, onRotate,  onReplacePage, onMove, onMoveTo, onDelete, onAddPages, problems = [], addedStamp = null, writtenOnPages, onClose }) {
  const dialog = useRef(null);
  // A page as it would be with the flip or angle being chosen, shown before it is kept.
  const [draft, setDraft] = useState(null);
  const pages = draft ? kept.map((page) => (page.id === draft.id ? draft : page)) : kept;
  const scroller = useRef(null);
  const findInput = useRef(null);
  const addInput = useRef(null);
  // Set while a picture moves from the side panel: its section goes, so the focus goes to the image's Move button.
  const focusMove = useRef(false);
  useEffect(() => {
    if (!focusMove.current) return;
    const move = document.querySelector('[aria-labelledby="preview-image"] [aria-haspopup="dialog"]:enabled');
    if (!move) return;
    focusMove.current = false;
    move.focus();
  });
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
  // Full screen shows only the page, in the preview itself: the arrows and a line of facts remain.
  const [presenting, setPresenting] = useState(false);
  const [hint, setHint] = useState(false);
  // Clear display: full screen with every button and line of facts hidden, so only the page shows.
  const [clean, setClean] = useState(false);
  const [cleanHint, setCleanHint] = useState(false);
  // The phone layout, on the same screens as the `phone` variant in the styles. The preview only opens in a browser.
  const [narrow, setNarrow] = useState(() => window.matchMedia(PHONE).matches);
  useEffect(() => {
    const query = window.matchMedia(PHONE);
    const update = () => setNarrow(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const narrowNow = useRef(narrow);
  narrowNow.current = narrow;
  const [findOpen, setFindOpen] = useState(false);
  // The phone's sheet that is open, and the button that opened it.
  const [panel, setPanel] = useState(null);
  // A finger that may turn out to be a swipe or a tap.
  const swipe = useRef(null);
  const padding = useRef(PAD_Y);
  padding.current = narrow ? (presenting ? PAD_Y_PHONE_FULL : PAD_Y_PHONE) : presenting ? PAD_Y_FULL : PAD_Y;
  const presentingNow = useRef(false);
  // Full screen pages are moved by dragging them, with the hand cursor.
  const grab = useRef(null);
  const [panning, setPanning] = useState(false);
  presentingNow.current = presenting;
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState([]);
  const [searching, setSearching] = useState(false);
  const [active, setActive] = useState(0);
  // What is being typed in the pager; null shows the page in view.
  const [typed, setTyped] = useState(null);
  // On touch screens, dragging scrolls, except on the picture that was tapped: its page id.
  const [unlocked, setUnlocked] = useState(null);
  // Unticked, the handles stretch width and height separately.
  const [locked, setLocked] = useState(true);
  // The added image that was pressed last, which the side panel's Image section is about.
  const [selectedStamp, setSelectedStamp] = useState(addedStamp);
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
  // Removes the whole output page in view; the preview moves on to the next one, or the one before.
  function removePage() {
    const next = sheets[at + 1] ?? sheets[at - 1];
    onDelete(new Set(sheets[at].map((page) => page.id)), next?.[0].id ?? null);
  }
  // Removes one page from the thumbnails; the page in view stays, unless it is the one removed.
  function removeAt(index) {
    const keep = index === at ? sheets[at + 1] ?? sheets[at - 1] : sheets[at];
    onDelete(new Set(sheets[index].map((page) => page.id)), keep?.[0].id ?? null);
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
  // What is scrolled through: the pages of the output, each a list of one page.
  const sheets = groupPages(pages);
  const holds = (id) => (sheet) => sheet.some((page) => page.id === id);
  const at = Math.max(0, sheets.findIndex(holds(currentId)));
  const current = pages.find((page) => page.id === currentId) ?? pages[0];

  /** The size of the output page a picture is on, in the units the layout uses. */
  function pageOfPicture(page = current) {
    return sheetOfPicture(page)?.page ?? null;
  }

  /** That page as laid out, with where its picture sits on it. */
  function sheetOfPicture(page = current) {
    const meta = metas.current.get(keyOf(page));
    const sheet = sheets.find(holds(page.id));
    if (!meta || !sheet) return null;
    const sideways = page.rotation % 180 !== 0;
    const [width, height] = sideways ? [meta.height, meta.width] : [meta.width, meta.height];
    return sheetFor(width, height, true, layoutFor(sheet[0], layout), likes.get(page.id), page.place) ?? null;
  }

  /** A page as shown, the way an added image on it is measured; null while its size is not known. */
  function viewportOf(page) {
    const meta = metas.current.get(keyOf(page));
    if (!meta) return null;
    if (fileOf(page).kind === "image") {
      const size = pageOfPicture(page);
      return size && pictureViewport(...size);
    }
    return meta.page.getViewport({ scale: 1, rotation: (meta.page.rotate + page.rotation) % 360 });
  }

  // Takes this page's picture off it and onto another page as an added image. The page stays, with a white picture.
  async function movePictureTo(id, from = current) {
    const target = pageOf(id);
    const meta = metas.current.get(keyOf(from));
    const sheet = sheets.find(holds(from.id));
    const to = target && viewportOf(target);
    if (!target || !meta || !sheet || !to) return;
    const sideways = from.rotation % 180 !== 0;
    const [width, height] = sideways ? [meta.height, meta.width] : [meta.width, meta.height];
    const { page: [pageWidth, pageHeight], box } = sheetFor(width, height, true, layoutFor(sheet[0], layout), likes.get(from.id), from.place);
    try {
      // On its page, in thousandths of the page's width, as an added image is kept.
      const placed = {
        id: newId(),
        file: await turnedPicture(fileOf(from).file, from.rotation),
        cx: ((box.x + box.width / 2) / pageWidth) * 1000,
        cy: (1 - (box.y + box.height / 2) / pageHeight) * 1000,
        width: (box.width / pageWidth) * 1000,
        height: (box.height / pageWidth) * 1000,
        turn: 0,
      };
      const moved = transferredStamp(liftedPicture(from, placed), pictureViewport(pageWidth, pageHeight), to);
      await onMovePicture(from.id, target.id, moved, await blankPicture(...pageShape(from, width, height)));
      say(`Picture moved to page ${number(target.id)}`);
      setSelectedStamp(moved.id);
      if (from.id === current.id) onCurrent(target.id);
    } catch {
      setAddError("The picture could not be moved.");
    }
  }

  // The shape of the page under a picture, for the white one left when the picture goes. A picture turned by itself
  // sits on a page the shape it was before.
  const pageShape = (page, width, height) => ((page.spun ?? 0) % 180 ? [height, width] : [width, height]);

  // Takes the picture off its page. The page stays, white, with any added images.
  async function removePicture(id) {
    const page = pageOf(id);
    const meta = metas.current.get(keyOf(page));
    if (!meta) return;
    const sideways = page.rotation % 180 !== 0;
    const size = sideways ? [meta.height, meta.width] : [meta.width, meta.height];
    try {
      await onMovePicture(id, null, null, await blankPicture(...pageShape(page, ...size)));
      say("Image removed");
    } catch {
      setAddError("The picture could not be removed.");
    }
  }

  // Takes an added image from `fromId`'s page to another page, in the same place and size on it.
  function transferStamp(fromId, added, toId) {
    const [source, target] = [pageOf(fromId), pageOf(toId)];
    const [from, to] = [source && viewportOf(source), target && viewportOf(target)];
    if (!source || !target || !from || !to || source.id === target.id) return false;
    onMoveStamp(source.id, target.id, transferredStamp(added, from, to));
    say(`Image moved to page ${number(target.id)}`);
    return true;
  }

  // The drop-down: the picked image goes, and the preview follows it.
  function moveImageTo(id) {
    if (picked && transferStamp(current.id, picked, id)) onCurrent(id);
  }

  /** Whether choosing a position would move the current image at all. */
  function moves(setting, dragged, value) {
    const meta = metas.current.get(keyOf(current));
    const sheet = sheets.find(holds(current.id));
    if (!meta || !sheet) return true;
    const sideways = current.rotation % 180 !== 0;
    const [width, height] = sideways ? [meta.height, meta.width] : [meta.width, meta.height];
    const shaped = layoutFor(sheet[0], layout);
    const where = (own) => sheetFor(width, height, true, shaped, likes.get(current.id), own)?.box;
    const now = where(current.place);
    const next = where({ ...current.place, [setting]: value, [dragged]: undefined });
    return !now || !next || Math.abs(now.x - next.x) > 0.5 || Math.abs(now.y - next.y) > 0.5;
  }
  /** Whether the current image has any spare room along an axis: its two ends would sit apart. */
  function room(setting, dragged, first, last) {
    const meta = metas.current.get(keyOf(current));
    const sheet = sheets.find(holds(current.id));
    if (!meta || !sheet) return true;
    const sideways = current.rotation % 180 !== 0;
    const [width, height] = sideways ? [meta.height, meta.width] : [meta.width, meta.height];
    const shaped = layoutFor(sheet[0], layout);
    const where = (value) =>
      sheetFor(width, height, true, shaped, likes.get(current.id), { ...current.place, [setting]: value, [dragged]: undefined })?.box;
    const [one, other] = [where(first), where(last)];
    if (!one || !other) return true;
    return Math.abs(one.x - other.x) > 0.5 || Math.abs(one.y - other.y) > 0.5;
  }
  // The file counts too: a page can be given another picture and keep its id.
  const listKey = pages.map((page) => `${page.id}@${keyOf(page)}`).join();
  const ready = area && measured === listKey;
  const title = `Page ${number(currentId)}, from ${fileOf(current).name}`;

  // The way out is shown for a few seconds when the page goes full screen.
  useEffect(() => {
    if (!presenting) return;
    setHint(true);
    const timer = setTimeout(() => setHint(false), 4000);
    return () => clearTimeout(timer);
  }, [presenting]);

  // Leaving full screen also brings the buttons back. Going clear shows the way back for a moment.
  useEffect(() => {
    if (!presenting) setClean(false);
  }, [presenting]);
  useEffect(() => {
    if (!clean) return setCleanHint(false);
    setCleanHint(true);
    const timer = setTimeout(() => setCleanHint(false), 3000);
    return () => clearTimeout(timer);
  }, [clean]);

  // The button that was pressed to go full screen or clear is gone once the view changes, and focus
  // would fall to the page behind, so H, F and the arrows would do nothing. The page view takes it.
  const firstView = useRef(true);
  useEffect(() => {
    if (firstView.current) {
      firstView.current = false;
      return;
    }
    scroller.current?.focus({ preventScroll: true });
  }, [presenting, clean]);

  const togglePresenting = () => setPresenting((on) => !on);

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
    scroller.current.focus();
    // A page is fitted inside the view less the room for its crop marks and the page buttons.
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const padX = presentingNow.current ? (narrowNow.current ? 8 : 0) : padXFor(width);
      setArea({ width: Math.max(1, width - 2 * padX), height: Math.max(1, height - 2 * padding.current), padX, padY: padding.current });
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
    const placed = sheet.map((page) => {
      const meta = metas.current.get(keyOf(page));
      const sideways = page.rotation % 180 !== 0;
      const width = sideways ? meta.height : meta.width;
      const height = sideways ? meta.width : meta.height;
      const isImage = fileOf(page).kind === "image";
      const layedOut = sheetFor(width, height, isImage, shaped, likes.get(page.id), page.place);
      const whole = { x: 0, y: 0, width, height };
      // How wide an image is before the user resizes it.
      const fitted = isImage ? sheetFor(width, height, true, shaped, likes.get(page.id), undefined).box : null;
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
      // The page's size in points, for what the export writes on it.
      points: placed[0].size,
      items: placed.map(({ page, meta, layedOut, fitted, box }) => ({
        page,
        meta,
        fitted: fitted && { width: fitted.width * scale, height: fitted.height * scale },
        box: layedOut ? onScreen(box) : { left: 0, top: 0, ...frame },
        // The whole page is the cell an image may move in.
        cell: { left: 0, top: 0, ...frame },
        // Where the margin starts, for the guide lines.
        area: layedOut?.area ? onScreen(layedOut.area) : { left: 0, top: 0, ...frame },
      })),
    };
  }

  // Each page has a slot as tall as the view (or the zoomed page), so one shows at a time.
  const elementOf = (id) => scroller.current.querySelector(`[data-slot="${sheets.find(holds(id))[0].id}"]`);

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
    scrollTo(elementOf(sheet[0].id).offsetTop);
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
    for (const element of view.querySelectorAll("[data-slot]")) {
      const seen = Math.min(bottom, element.offsetTop + element.offsetHeight) - Math.max(top, element.offsetTop);
      const share = seen / Math.min(element.offsetHeight, view.clientHeight);
      if (share > most + 0.01) [best, most] = [element.dataset.slot, share];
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
    if (ready && started.current) scrollTo(elementOf(currentId).offsetTop);
  }, [ready, listKey]);

  // Opens at the page that was asked for.
  useLayoutEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    scrollTo(elementOf(currentId).offsetTop);
  }, [ready]);

  // In full screen a page change, or going in and out of it, puts the view on the page in view.
  useLayoutEffect(() => {
    if (ready && started.current) scrollTo(elementOf(currentId).offsetTop);
  }, [currentId, presenting, narrow]);

  // A resized window resizes the pages, so the page in view is brought back.
  useLayoutEffect(() => {
    if (ready && started.current) scrollTo(elementOf(currentId).offsetTop);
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
  // The device's own zoom gestures: a pinch on a touch screen, and on a trackpad (which arrives as
  // a wheel with Ctrl held) zoom the page in steps as fine as the fingers.
  const zoomTo = useRef(null);
  zoomTo.current = (next) => changeZoom(Math.min(Math.max(next, ZOOMS[0]), ZOOMS.at(-1)));
  const zoomNow = useRef(1);
  zoomNow.current = zoom;
  useEffect(() => {
    const view = scroller.current;
    const onWheel = (event) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      const delta = Math.max(-12, Math.min(12, event.deltaY));
      zoomTo.current(zoomNow.current * Math.exp(-delta * 0.02));
    };
    view.addEventListener("wheel", onWheel, { passive: false });
    return () => view.removeEventListener("wheel", onWheel);
  }, []);
  const fingers = useRef(new Map());
  const pinch = useRef(null);
  const spread = () => {
    const [a, b] = [...fingers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y) || 1;
  };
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

  // Any number of images can be picked at once; each goes on the page, the last one selected.
  async function addImages(list) {
    setAddError("");
    const meta = metas.current.get(keyOf(current));
    const onPicture = fileOf(current).kind === "image";
    const made = [];
    const unread = [];
    // On a photo page an image starts with the photo's margins; on a PDF page, small and in the middle.
    const sheet = onPicture ? sheetOfPicture(current) : null;
    const frame = sheet && frameFor(sheet, current.frame, fileOf(current).blank);
    for (const picked of list) {
      try {
        if (onPicture) {
          const image = await stampForPicture(picked, ...(sheet?.page ?? [meta.width, meta.height]));
          made.push(frame ? framedStamp(image, frame) : image);
        } else made.push(await stampFromFile(picked, meta.page, current.rotation));
      } catch {
        unread.push(picked.name);
      }
    }
    if (made.length > 0) {
      const added = onPicture ? made : fanOut(made);
      stamp(current.id, [...(current.stamps ?? []), ...added]);
      setSelectedStamp(added[added.length - 1].id);
    }
    if (unread.length > 0) setAddError(`${unread.join(", ")}: ${unread.length === 1 ? "this image" : "these images"} could not be read.`);
  }

  const step = (by) => matches.length > 0 && setActive((active + by + matches.length) % matches.length);

  const noMatches = Boolean(query) && !searching && matches.length === 0;

  function onKeyDown(event) {
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && key === "f") {
      event.preventDefault();
      // On a phone the box is not there until search is opened, and it takes the focus itself.
      if (narrow) setFindOpen(true);
      findInput.current?.focus();
      findInput.current?.select();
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
    else if (key === "f") togglePresenting();
    else if (key === "h" && presenting) setClean((on) => !on);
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
  const stamps = current.stamps ?? [];
  const picked = stamps.find((added) => added.id === selectedStamp);
  const pageNumber = number(currentId);
  // This page's own choice, named so it does not hide the place() function.
  const own = current.place;
  const chosenOf = (setting, dragged) => own?.[setting] ?? (own?.[dragged] === undefined ? layout[setting] : null);
  const [chosenRow, chosenColumn] = [chosenOf("position", "cy"), chosenOf("align", "cx")];
  // An axis with no spare room (a picture as wide as the page, say) drops out of the pad, so a
  // full-width picture gets only top, middle and bottom, and a full-height one left, centre and right.
  const roomY = isImage ? room("position", "cy", "top", "bottom") : true;
  const roomX = isImage ? room("align", "cx", "left", "right") : true;
  const padRows = roomY || !roomX ? ROWS : [null];
  const padColumns = roomX || !roomY ? COLUMNS : [null];
  // A place is open when it would move the picture along either axis.
  const cells = padRows.flatMap((rowPair) =>
    padColumns.map((columnPair) => {
      const [row, rowName] = rowPair ?? [];
      const [column, columnName] = columnPair ?? [];
      return {
        row,
        column,
        label: `Align ${[rowName, columnName].filter(Boolean).join(" ")}`,
        pressed: isImage && (!row || chosenRow === row) && (!column || chosenColumn === column),
        enabled: !disabled && isImage && ((row && moves("position", "cy", row)) || (column && moves("align", "cx", column))),
      };
    }),
  );
  // One click is one change: the axes in the pad are set together, and a resize is kept.
  const alignTo = ({ row, column }) =>
    place(currentId, {
      ...own,
      ...(row ? { position: row, cy: undefined } : {}),
      ...(column ? { align: column, cx: undefined } : {}),
    });
  // An added image has its own pad, which aligns it to its page and leaves the picture alone.
  const stampView =
    picked && isImage
      ? pictureViewport(...(pageOfPicture() ?? [1, 1]))
      : picked && metas.current.get(keyOf(current))?.page
        ? metas.current.get(keyOf(current)).page.getViewport({ scale: 1, rotation: (metas.current.get(keyOf(current)).page.rotate + current.rotation) % 360 })
        : null;
  // On a photo page it keeps the margins the photo does, which may be a PDF page's rather than the Margin menu's.
  const margins = picked && isImage ? sheetOfPicture()?.area : null;
  const gaps = margins ? [margins.x, margins.y] : marginOf(layout);
  const spare = stampView ? stampSpare(picked, stampView, gaps) : { x: true, y: true };
  const stampRows = spare.y || !spare.x ? ROWS : [null];
  const stampColumns = spare.x || !spare.y ? COLUMNS : [null];
  const stampCells = stampView
    ? stampRows.flatMap((rowPair) =>
        stampColumns.map((columnPair) => {
          const [row, rowName] = rowPair ?? [];
          const [column, columnName] = columnPair ?? [];
          const target = alignedStamp(picked, stampView, row, column, gaps);
          return {
            label: `Align image ${[rowName, columnName].filter(Boolean).join(" ")}`,
            pressed: !target.moves,
            enabled: !disabled && target.moves,
            target,
          };
        }),
      )
    : [];
  const alignStampTo = ({ target }) =>
    stamp(current.id, stamps.map((added) => (added.id === picked.id ? { ...added, cx: target.cx, cy: target.cy } : added)));
  function removePicked() {
    stamp(current.id, stamps.filter((added) => added.id !== picked.id));
    setSelectedStamp(null);
  }
  // Added images are drawn in order, the last one on top. On a picture the picture itself is a layer
  // too, which an image can go behind; so is a PDF page's own content.
  const layerFor = (id) => ({
    front: canRestack(stamps, id, isImage),
    back: canRestack(stamps, id, isImage),
  });
  const restackBy = (id, toFront) => {
    const next = restack(stamps, id, toFront);
    if (next !== stamps) stamp(current.id, next);
  };
  // Draws the page itself, a picture or a PDF page's content, over or under the added images.
  const pageLayer = (
    <div className="mt-3 grid grid-cols-2 gap-2">
      <button type="button" className={ctl} title="Draw the picture over the added images" disabled={disabled || !layerFor(null).front} onClick={() => restackBy(null, true)}>
        To front
      </button>
      <button type="button" className={ctl} title="Draw the picture under the added images" disabled={disabled || !layerFor(null).back} onClick={() => restackBy(null, false)}>
        To back
      </button>
    </div>
  );
  const keepRatio = (
    <label className="flex items-center gap-2.5 text-sm text-ink pointer-coarse:min-h-11">
      <input type="checkbox" className="size-5 accent-accent" checked={locked} onChange={(event) => setLocked(event.target.checked)} />
      Keep ratio
    </label>
  );
  // In the side panel, Keep ratio is a switch that always stands beside the pad, with the two layer buttons in a row under them.
  const layers = (id, over) => (
    <div role="group" aria-label="Layer" className="mt-2 grid grid-cols-2 gap-2">
      {[
        [true, "To front", <ToFrontIcon key="front" size={16} />, `Draw ${over} over`],
        [false, "To back", <ToBackIcon key="back" size={16} />, `Draw ${over} under`],
      ].map(([toFront, name, icon, title]) => (
        <button
          key={name}
          type="button"
          className="flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-lg bg-tint px-1 text-[13px] font-medium text-ink hover:bg-well/60 disabled:opacity-40 pointer-coarse:min-h-11"
          title={title}
          disabled={disabled || !layerFor(id)[toFront ? "front" : "back"]}
          onClick={() => restackBy(id, toFront)}
        >
          {icon}
          {name}
        </button>
      ))}
    </div>
  );
  const ratioSwitch = (
    <button
      type="button"
      role="switch"
      aria-checked={locked}
      className="group flex min-w-0 flex-1 flex-col items-center justify-center gap-2 rounded-lg text-sm font-medium text-ink"
      onClick={() => setLocked(!locked)}
    >
      Keep ratio
      <span aria-hidden className="relative h-6 w-10 shrink-0 rounded-full bg-control transition-colors group-aria-checked:bg-accent">
        <span className="absolute left-0.5 top-0.5 size-5 rounded-full bg-surface transition-transform group-aria-checked:translate-x-4 group-aria-checked:bg-on-accent" />
      </span>
    </button>
  );
  // The magnifier and Fit: in the top bar, and over the page in full screen.
  const zoomBlock = (className, withFullscreen = false) => (
    <div className={className}>
      {button("Zoom out", "−", zoom > ZOOMS[0], zoomOut, bare)}
      <span className="flex min-w-14 items-center justify-center text-sm font-medium">{Math.round(zoom * 100)}%</span>
      {button("Zoom in", "+", zoom < ZOOMS.at(-1), zoomIn, bare)}
      <button type="button" className={`${bare} px-3`} aria-label="Fit page" title="Fit page" onClick={() => changeZoom(1)}>
        Fit
      </button>
      {withFullscreen && (
        <button
          type="button"
          className={`${bare} !min-w-9 !px-0 pointer-coarse:!min-w-11`}
          aria-label={presenting ? "Exit fullscreen" : "Enter fullscreen"}
          title={presenting ? "Exit fullscreen" : "Enter fullscreen"}
          onClick={togglePresenting}
        >
          {presenting ? <ExitFullscreenIcon size={18} /> : <FullscreenIcon size={18} />}
        </button>
      )}
    </div>
  );
  const count = `${sheets.length} ${sheets.length === 1 ? "page" : "pages"}`;
  // Shown in the side panel, and on a phone in the Layout sheet.
  // Resizing without a drag, on a phone: each press is a tenth larger or smaller.
  const sizeRow = (name, smaller, larger) => (
    <div role="group" aria-label={`${name} size`} className="mt-3 grid grid-cols-2 gap-2">
      <button type="button" className={`${ctl} min-h-11`} aria-label={`Make the ${name} smaller`} disabled={disabled || !smaller} onClick={smaller || undefined}>
        Smaller
      </button>
      <button type="button" className={`${ctl} min-h-11`} aria-label={`Make the ${name} larger`} disabled={disabled || !larger} onClick={larger || undefined}>
        Larger
      </button>
    </div>
  );
  /** Sets the picture `factor` times its size, or null when the page leaves it no room to change. */
  const resizePicture = (factor) => {
    const meta = metas.current.get(keyOf(current));
    if (!meta) return null;
    const sideways = current.rotation % 180 !== 0;
    const [width, height] = sideways ? [meta.height, meta.width] : [meta.width, meta.height];
    const shaped = layoutFor(sheets[at][0], layout);
    const boxFor = (own) => sheetFor(width, height, true, shaped, likes.get(current.id), own)?.box;
    const [box, fitted] = [boxFor(current.place), boxFor(undefined)];
    if (!box || !fitted) return null;
    const next = { ...current.place, scale: Math.max(0.1, (box.width / fitted.width) * factor) };
    return Math.abs(boxFor(next).width - box.width) > box.width * 0.01 ? () => place(currentId, next) : null;
  };
  const resizeImage = (factor) => {
    const viewport = viewportOf(current);
    if (!viewport || !picked) return null;
    const sized = sizedStamp(picked, viewport, factor);
    return sized.changes ? () => stamp(currentId, stamps.map((other) => (other.id === picked.id ? sized.stamp : other))) : null;
  };
  /** Turns one added image on a page a quarter turn, without turning the page. */
  const turnStamp = (id, added, degrees = 90) => {
    const page = pageOf(id);
    const viewport = viewportOf(page);
    if (viewport) stamp(id, page.stamps.map((other) => (other.id === added.id ? turnedStamp(added, viewport, degrees) : other)));
  };
  // The one way back to an image the picture is covering, which cannot be picked.
  const coveredLayer = stamps.some((added) => added.behind) && pageLayer;
  const touchHint = <p className="mt-3 hidden text-xs text-muted pointer-coarse:block">Tap the picture on the page, then drag it or its dots.</p>;
  const hasPicture = isImage && !picked && !fileOf(current).blank;
  // Flip and rotate, for the picture or the picked image. Each change starts from the page as it is kept.
  const keptPage = kept.find((page) => page.id === current.id) ?? current;
  const commit = () => {
    if (!draft) return;
    if (JSON.stringify(draft) !== JSON.stringify(keptPage)) {
      onReplacePage(draft);
      say("Image rotated");
    }
    setDraft(null);
  };
  const flipped = (next) => {
    setDraft(null);
    onReplacePage(next);
    say("Image flipped");
  };
  const withPicked = (change) => ({
    ...keptPage,
    stamps: keptPage.stamps.map((added) => (added.id === picked.id ? change(added, viewportOf(keptPage)) : added)),
  });
  const transforms = picked
    ? stampView && (
        <TransformControls
          key={picked.id}
          panel={!narrow}
          flipped={{ x: Boolean(picked.flipX), y: Boolean(picked.flipY) }}
          angle={stampAngle(picked, stampView)}
          disabled={disabled}
          onFlip={(axis) => flipped(withPicked((added, viewport) => flipStamp(added, viewport, axis)))}
          onPreview={(angle) => setDraft(withPicked((added, viewport) => turnStampTo(added, viewport, angle)))}
          onCommit={commit}
        />
      )
    : hasPicture && (
        <TransformControls
          key={current.id}
          panel={!narrow}
          // A flip as seen is one of the file's own two, which swap on a sideways page.
          flipped={(current.rotation - (current.spun ?? 0)) % 180 ? { x: Boolean(current.flipY), y: Boolean(current.flipX) } : { x: Boolean(current.flipX), y: Boolean(current.flipY) }}
          angle={pictureAngle(current)}
          disabled={disabled}
          onFlip={(axis) => flipped(flipPicture(keptPage, axis))}
          onPreview={(angle) => setDraft(turnPicture(keptPage, angle))}
          onCommit={commit}
        />
      );
  // The section's heading, with Reset beside it: it takes off what `changed` says is there.
  const titleRow = (id, changed, reset) => (
    <div className="flex items-center justify-between gap-3">
      {/* In the side panel it is the size of the page number's heading above. */}
      <h2 id={id} className={narrow ? heading : "font-display text-base font-bold leading-tight text-ink"}>
        Image
      </h2>
      <button
        type="button"
        className="-mr-2 inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-ink hover:bg-tint disabled:text-muted disabled:opacity-60 disabled:hover:bg-transparent pointer-coarse:h-11"
        aria-label="Reset image"
        title="Reset image"
        disabled={disabled || !changed}
        onClick={() => {
          setDraft(null);
          onReplacePage(reset());
          say("Image reset");
        }}
      >
        <RotateLeftIcon size={14} />
        Reset
      </button>
    </div>
  );
  const unflipped = { flipX: false, flipY: false };
  // The picture as it was added: upright on its page, unmirrored, and where the layout puts it.
  const pictureTitle = () =>
    titleRow(
      "preview-picture",
      current.place || pictureAngle(current) || current.flipX || current.flipY,
      () => ({ ...turnPicture(keptPage, 0), ...unflipped, place: undefined }),
    );
  // An added image keeps where it was put and its size; only its turning and mirroring come off.
  const imageTitle = () =>
    titleRow(
      "preview-image",
      (stampView && stampAngle(picked, stampView)) || picked.flipX || picked.flipY,
      () => withPicked((added, viewport) => ({ ...turnStampTo(added, viewport, 0), ...unflipped })),
    );
  const pictureSection = hasPicture && (
      <>
        <section aria-labelledby="preview-picture">
          {narrow ? (
            <>
              {pictureTitle()}
              {transforms}
              <div className="mt-3 flex items-start gap-4">
                <AlignPad cells={cells} columns={padColumns.length} onPick={alignTo} />
                <div className="min-w-0 pt-1">{keepRatio}</div>
              </div>
              {sizeRow("picture", resizePicture(1 / 1.1), resizePicture(1.1))}
              {onMovePicture && sheets.length > 1 && (
                <label className="mt-3 block text-sm font-medium text-ink">
                  Move picture to page
                  <Dropdown
                    className="mt-1 h-10 w-full rounded border border-control bg-surface px-2 text-sm text-ink pointer-coarse:min-h-11"
                    value=""
                    placeholder="Choose a page…" title="Puts this picture on that page as an added image, and leaves this page white"
                    disabled={disabled || !ready}
                    options={sheets.filter((sheet) => sheet[0].id !== current.id).map((sheet) => ({ value: sheet[0].id, label: `Page ${number(sheet[0].id)}` }))}
                    onChange={movePictureTo}
                  />
                </label>
              )}
              {coveredLayer}
              {onMovePicture && (
                <button type="button" className={`${ctl} mt-2 w-full`} disabled={disabled || !ready || fileOf(current).blank} onClick={() => removePicture(current.id)}>
                  Remove image
                </button>
              )}
              {touchHint}
            </>
          ) : (
            <>
              {pictureTitle()}
              {transforms}
              <div className="mt-3 flex items-stretch gap-2">
                <AlignPad cells={cells} columns={padColumns.length} onPick={alignTo} />
                {ratioSwitch}
              </div>
              {/* Here only to bring back an image the picture is covering, which cannot be picked. */}
              {stamps.some((added) => added.behind) && layers(null, "the picture")}
              {touchHint}
              <div className="mt-4 grid grid-cols-3 gap-1 border-t border-line pt-3">
                <button type="button" className={tile} title="Add an image on top of this picture" disabled={disabled || !ready} onClick={() => addInput.current.click()}>
                  <ImagePlusIcon size={20} />
                  Add image
                </button>
                <MoveImagePopover
                  what="picture"
                  title="Puts this picture on that page as an added image, and leaves this page white"
                  className={tile}
                  sheets={sheets}
                  currentId={current.id}
                  fileOf={fileOf}
                  options={layout}
                  likes={likes}
                  disabled={disabled || !ready || !onMovePicture}
                  onMove={(id) => {
                    focusMove.current = true;
                    movePictureTo(id);
                  }}
                />
                <button type="button" className={tile} title="Take the picture off and leave this page white" disabled={disabled || !ready || !onMovePicture || fileOf(current).blank} onClick={() => removePicture(current.id)}>
                  <TrashIcon size={20} />
                  Remove
                </button>
              </div>
            </>
          )}
        </section>
      </>
    );
  const imageSection = picked && (
      <>
        <section aria-labelledby="preview-image">
          {imageTitle()}
          {transforms}
          {narrow ? (
            <div className="mt-3 flex items-start gap-4">
              {stampCells.length > 0 && <AlignPad cells={stampCells} columns={stampColumns.length} onPick={alignStampTo} />}
              <div className="flex min-w-0 flex-col gap-3 pt-1">{keepRatio}</div>
            </div>
          ) : (
            <>
              <div className="mt-3 flex items-stretch gap-2">
                {stampCells.length > 0 && <AlignPad cells={stampCells} columns={stampColumns.length} onPick={alignStampTo} />}
                {ratioSwitch}
              </div>
              {layers(picked.id, "this image")}
            </>
          )}
          {narrow && sizeRow("image", resizeImage(1 / 1.1), resizeImage(1.1))}
          {/* The image by itself, not the page it is on. */}
          {narrow && (
            <div role="group" aria-label="Image rotation" className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" className={`${ctl} flex min-h-11 items-center justify-center gap-2`} aria-label="Rotate the image left" disabled={disabled} onClick={() => turnStamp(currentId, picked, -90)}>
                <RotateLeftIcon size={16} />
                Left
              </button>
              <button type="button" className={`${ctl} flex min-h-11 items-center justify-center gap-2`} aria-label="Rotate the image right" disabled={disabled} onClick={() => turnStamp(currentId, picked, 90)}>
                <RotateRightIcon size={16} />
                Right
              </button>
            </div>
          )}
          {narrow ? (
            <>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                className={ctl}
                title="Draw this image over the others"
                disabled={disabled || !layerFor(picked.id).front}
                onClick={() => restackBy(picked.id, true)}
              >
                To front
              </button>
              <button
                type="button"
                className={ctl}
                title="Draw this image under the others"
                disabled={disabled || !layerFor(picked.id).back}
                onClick={() => restackBy(picked.id, false)}
              >
                To back
              </button>
            </div>
            {onMoveStamp && sheets.length > 1 && (
              <label className="mt-3 block text-sm font-medium text-ink">
                Move image to page
                <Dropdown
                  className="mt-1 h-10 w-full rounded border border-control bg-surface px-2 text-sm text-ink pointer-coarse:min-h-11"
                  value=""
                  placeholder="Choose a page…"
                  disabled={disabled || !ready}
                  options={sheets.filter((sheet) => sheet[0].id !== current.id).map((sheet) => ({ value: sheet[0].id, label: `Page ${number(sheet[0].id)}` }))}
                  onChange={moveImageTo}
                />
              </label>
            )}
            <div className="mt-2 flex flex-col gap-2">
              <button title="Take the selected image off this page" type="button" className={`${ctl} w-full`} disabled={disabled} onClick={removePicked}>
                Remove image
              </button>
              <button title="Add one more image on top of this page" type="button" className={`${ctl} w-full`} disabled={disabled || !ready} onClick={() => addInput.current.click()}>
                Add another image
              </button>
            </div>
            </>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-3 gap-1 border-t border-line pt-3">
                <button type="button" className={tile} title="Add one more image on top of this page" disabled={disabled || !ready} onClick={() => addInput.current.click()}>
                  <ImagePlusIcon size={20} />
                  Add image
                </button>
                <MoveImagePopover
                  className={tile}
                  sheets={sheets}
                  currentId={current.id}
                  fileOf={fileOf}
                  options={layout}
                  likes={likes}
                  disabled={disabled || !ready || !onMoveStamp}
                  onMove={moveImageTo}
                />
                <button type="button" className={tile} title="Take the selected image off this page" disabled={disabled} onClick={removePicked}>
                  <TrashIcon size={20} />
                  Remove
                </button>
              </div>
            </>
          )}
        </section>
      </>
    );
  const pageTotal = sheets.length;
  const closeFind = () => {
    setQuery("");
    setFindOpen(false);
  };
  const icon = "flex size-10 shrink-0 items-center justify-center rounded-[10px] text-ink disabled:opacity-30 aria-disabled:opacity-30";
  const phoneHeader = (
    <header hidden={presenting} className="flex h-14 shrink-0 items-center gap-0.5 bg-surface px-2 short:h-12">
      {findOpen ? (
        <>
          <div className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-[10px] bg-tint px-2.5 focus-within:ring-2 focus-within:ring-accent-fg">
            <SearchIcon size={18} />
            {/* 16px: below that, an iPhone zooms the page in when the box is tapped. */}
            <input
              ref={findInput}
              autoFocus
              type="text"
              enterKeyHint="search"
              aria-label="Find in pages"
              placeholder="Find in pages"
              className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                step(1);
              }}
            />
            <span role="status" className="shrink-0 whitespace-nowrap text-xs text-muted">
              {!query || !ready ? "" : searching ? "…" : noMatches ? "0 found" : `${active + 1} of ${matches.length}`}
            </span>
          </div>
          {button("Previous match", <ChevronUpIcon />, matches.length > 0, () => step(-1), icon)}
          {button("Next match", <ChevronDownIcon />, matches.length > 0, () => step(1), icon)}
          <button type="button" className={icon} aria-label="Close search" onClick={closeFind}>
            <CloseIcon size={18} />
          </button>
        </>
      ) : (
        <>
          <button type="button" className="h-10 shrink-0 px-2 text-sm font-semibold" aria-label="Done, close the preview" onClick={() => dialog.current.close()}>
            Done
          </button>
          <p className="min-w-0 flex-1 truncate text-center text-sm font-semibold" title={title}>
            Page {at + 1} of {pageTotal}
          </p>
          {button("Undo", <UndoIcon />, canUndo, takeBack, icon)}
          {button("Redo", <RedoIcon />, canRedo, bringBack, icon)}
          <button type="button" className={icon} aria-label="Search" onClick={() => setFindOpen(true)}>
            <SearchIcon size={20} />
          </button>
        </>
      )}
    </header>
  );
  const action = (label, name, content, enabled, onClick, popup) => (
    <button
      type="button"
      aria-label={name}
      aria-haspopup={popup}
      disabled={!enabled}
      className="flex h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-[10px] text-[11px] font-medium text-ink disabled:opacity-30 short:h-10 short:flex-row short:gap-1.5"
      onClick={onClick}
    >
      {content}
      {label}
    </button>
  );
  const phoneBar = (
    <div hidden={presenting} role="toolbar" aria-label="Page tools" className="grid shrink-0 grid-cols-6 border-t border-line bg-surface px-1 py-1">
      {action("Left", "Rotate left", <RotateLeftIcon />, !disabled, () => rotate(currentId, -90))}
      {action("Right", "Rotate right", <RotateRightIcon />, !disabled, () => rotate(currentId, 90))}
      {action("Layout", "Page layout", <LayoutIcon />, !disabled, (event) => setPanel({ name: "layout", opener: event.currentTarget }), "dialog")}
      {action("Image", "Add image", <ImagePlusIcon size={18} />, !disabled && ready, () => addInput.current.click())}
      {action("Move", "Move page", <HashIcon />, !disabled && Boolean(onMoveTo) && pageTotal > 1, (event) => setPanel({ name: "move", opener: event.currentTarget }), "dialog")}
      {action("Delete", "Delete page", <TrashIcon />, !disabled && Boolean(onDelete), removePage)}
    </div>
  );
  const addTile = onAddPages ? (
    <button
      type="button"
      aria-label="Add pages"
      disabled={disabled || !ready}
      className="flex h-[50px] w-10 short:h-9 items-center justify-center rounded border border-dashed border-control text-lg font-semibold text-ink disabled:opacity-40"
      onClick={() => pagesInput.current.click()}
    >
      +
    </button>
  ) : null;
  const layoutSheet = panel?.name === "layout" && (
    <BottomSheet
      title="Page layout"
      opener={panel.opener}
      onClose={() => setPanel(null)}
      footer={
        <button type="button" className="flex h-12 w-full items-center justify-center rounded-[10px] bg-accent text-sm font-semibold text-on-accent" onClick={() => setPanel(null)}>
          Done
        </button>
      }
    >
      <div className="flex flex-col gap-5">
        <ShapeSelect stacked labelled value={sheets[at][0].orientation ?? ""} disabled={disabled} onChange={(orientation) => shape(currentId, orientation)} />
        {pictureSection}
        {imageSection}
      </div>
    </BottomSheet>
  );
  const moveSheet = panel?.name === "move" && (
    <MoveSheet title={`Move page ${at + 1} to`} total={pageTotal} opener={panel.opener} onClose={() => setPanel(null)} onMove={send} />
  );
  // Full screen on a phone: the way through the pages, with no file name and no keys to speak of.
  const phonePager = (
    <div className="absolute inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-10 flex justify-center px-2">
      <div className="flex items-center rounded-full bg-surface p-1 shadow-sheet">
        {button("Previous page", <ChevronLeftIcon size={20} />, at > 0, () => goTo(at - 1), `${icon} !rounded-full`)}
        <span role="status" className="px-3 text-sm font-semibold">
          Page {at + 1} of {pageTotal}
        </span>
        {button("Next page", <ChevronRightIcon size={20} />, at < pageTotal - 1, () => goTo(at + 1), `${icon} !rounded-full`)}
      </div>
    </div>
  );

  return (
    <dialog
      ref={dialog}
      aria-label={title}
      // A sheet's own dialog is inside this one, and its closing is heard here too.
      onClose={(event) => event.target === event.currentTarget && onClose()}
      // Esc leaves full screen first, and only then closes the preview.
      onCancel={(event) => {
        if (event.target !== event.currentTarget || !presenting) return;
        event.preventDefault();
        setPresenting(false);
      }}
      onKeyDown={onKeyDown}
      // Only the backdrop reports the dialog itself as the target.
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      className={presenting || narrow ? "m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden rounded-none bg-page p-0 text-ink backdrop:bg-transparent" : "m-auto h-[calc(100dvh-1.5rem)] max-h-none w-[calc(100vw-1.5rem)] max-w-[110rem] overflow-hidden rounded-[10px] bg-page p-0 text-ink shadow-sheet backdrop:bg-black/60 lg:h-[calc(100dvh-3rem)] lg:w-[calc(100vw-3rem)]"}
    >
      <div className={`relative flex h-full flex-col ${narrow ? "pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]" : ""}`}>
        {narrow ? phoneHeader : (
        <header hidden={presenting} className="flex min-h-16 shrink-0 flex-wrap items-center gap-x-2 gap-y-2 border-b border-line px-3 py-2 min-[900px]:gap-x-3 min-[900px]:px-5">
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
          <div className="order-4 flex h-10 min-w-32 flex-1 items-center rounded border border-control bg-surface pl-3 min-[900px]:order-none min-[900px]:w-64 min-[900px]:flex-none pointer-coarse:h-11">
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
          {zoomBlock(`${group} order-5 min-[900px]:order-none`, true)}
          <button title="Close the preview"
            type="button"
            className="order-3 inline-flex h-10 items-center justify-center rounded bg-accent px-5 text-sm font-semibold text-on-accent hover:opacity-90 min-[900px]:order-none pointer-coarse:min-h-11"
            onClick={() => dialog.current.close()}
          >
            Done
          </button>
        </header>
        )}

        {!presenting && [addError, ...problems].filter(Boolean).length > 0 && (
          <div className="flex shrink-0 flex-col items-center gap-1.5 px-4 pt-2">
            {[addError, ...problems].filter(Boolean).map((problem) => {
              // A problem is a message, or a message with buttons to act on it.
              const { text, actions = [] } = typeof problem === "string" ? { text: problem } : problem;
              return (
                <p key={text} role="alert" className="flex w-fit max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded bg-surface px-3 py-1.5 text-center text-sm text-red-700 shadow-sheet dark:text-red-400">
                  <span>{text}</span>
                  {actions.map((action) => (
                    <button title={action.label} key={action.label} type="button" disabled={disabled} className="font-medium underline disabled:opacity-40 pointer-coarse:min-h-11" onClick={action.run}>
                      {action.label}
                    </button>
                  ))}
                </p>
              );
            })}
          </div>
        )}

        <div className={`flex min-h-0 flex-1 flex-col ${narrow ? "overflow-hidden" : `overflow-y-auto min-[900px]:grid min-[900px]:overflow-hidden ${presenting ? "min-[900px]:grid-cols-1" : "min-[900px]:grid-cols-[128px_minmax(0,1fr)_264px]"}`}`}>
          <div hidden={presenting} className={narrow ? "order-2 flex shrink-0 items-center bg-surface" : "flex shrink-0 items-center gap-2 border-b border-line px-2 min-[900px]:min-h-0 min-[900px]:flex-col min-[900px]:items-stretch min-[900px]:gap-0 min-[900px]:border-b-0 min-[900px]:border-r min-[900px]:px-0"}>
            <PreviewStrip
              sheets={sheets}
              at={at}
              sortable={Boolean(onMove) && !disabled}
              fileOf={fileOf}
              options={layout}
              likes={likes}
              writtenOnPages={writtenOnPages}
              onPick={goTo}
              onMove={move}
              onDelete={onDelete && !disabled && !narrow ? removeAt : undefined}
              small={narrow}
              tail={narrow ? addTile : null}
            />
            {onAddPages && !narrow && (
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

          <div className={narrow ? "order-1 flex min-h-0 min-w-0 flex-1 flex-col" : "flex h-[min(72svh,42rem)] min-w-0 shrink-0 flex-col min-[900px]:h-auto min-[900px]:min-h-0 min-[900px]:shrink"}>
            <div className="relative flex min-h-0 flex-1">
              <div
                ref={scroller}
                tabIndex={0}
                aria-label="Pages"
                data-no-outline
                onScroll={onScroll}
                // A press anywhere but on an added image lets go of the one that was picked.
                // In a clear display a double-click brings the buttons back.
                onDoubleClick={() => !narrow && clean && setClean(false)}
                onPointerDown={(event) => {
                  if (!event.target.closest("[data-stamp]")) setSelectedStamp(null);
                  if (event.target.closest("[data-item]")?.dataset.item !== unlocked) setUnlocked(null);
                  const view = event.currentTarget;
                  if (event.pointerType === "touch") {
                    // The first finger down starts afresh, so one whose release was missed cannot make a swipe a pinch.
                    if (event.isPrimary) {
                      fingers.current.clear();
                      pinch.current = null;
                    }
                    // A second finger makes it a pinch, and an added image or an unlocked picture has its own drag.
                    swipe.current =
                      narrow && event.isPrimary && !event.target.closest("[data-stamp]") && (!unlocked || event.target.closest("[data-item]")?.dataset.item !== unlocked)
                        ? { id: event.pointerId, x: event.clientX, y: event.clientY }
                        : null;
                    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
                    if (fingers.current.size === 2) pinch.current = { spread: spread(), zoom };
                    return;
                  }
                  if (!presenting || event.button !== 0 || event.target.closest("button, input, a")) return;
                  grab.current = { x: event.clientX, y: event.clientY, left: view.scrollLeft, top: view.scrollTop };
                  view.setPointerCapture(event.pointerId);
                  setPanning(true);
                }}
                onPointerMove={(event) => {
                  if (fingers.current.has(event.pointerId)) {
                    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
                    if (pinch.current && fingers.current.size === 2) zoomTo.current(pinch.current.zoom * (spread() / pinch.current.spread));
                    return;
                  }
                  if (!grab.current) return;
                  const view = event.currentTarget;
                  view.scrollLeft = grab.current.left - (event.clientX - grab.current.x);
                  view.scrollTop = grab.current.top - (event.clientY - grab.current.y);
                }}
                // Heard on the way down: a picture or added image keeps the release to itself, and a finger that
                // is never counted out would make the next touch look like a pinch.
                onPointerUpCapture={(event) => {
                  const from = swipe.current;
                  swipe.current = null;
                  // A zoomed page is dragged about, not turned.
                  if (from?.id === event.pointerId) {
                    const [across, down] = [event.clientX - from.x, event.clientY - from.y];
                    // Left or up goes on a page, right or down goes back. Too slanted to tell apart is neither.
                    const [long, short] = Math.abs(across) > Math.abs(down) ? [across, down] : [down, across];
                    if (zoom <= 1 && Math.abs(long) > 50 && Math.abs(long) > 1.5 * Math.abs(short)) goTo(long < 0 ? at + 1 : at - 1);
                    else if (presenting && Math.hypot(across, down) < 10) setClean((on) => !on);
                  }
                  fingers.current.delete(event.pointerId);
                  if (fingers.current.size < 2) pinch.current = null;
                  grab.current = null;
                  setPanning(false);
                }}
                onPointerCancelCapture={(event) => {
                  swipe.current = null;
                  fingers.current.delete(event.pointerId);
                  if (fingers.current.size < 2) pinch.current = null;
                  grab.current = null;
                  setPanning(false);
                }}
                // While dragging the page is free of its snap points; on letting go it settles on a page.
                // On a phone a fitted page does not scroll, so that the browser leaves a swipe to be heard.
                style={{ touchAction: narrow && zoom <= 1 ? "none" : "pan-x pan-y", ...(panning ? { scrollSnapType: "none" } : {}) }}
                className={`relative min-h-0 min-w-0 flex-1 snap-y snap-mandatory overflow-auto overscroll-contain outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${presenting ? (panning ? "cursor-grabbing select-none" : "cursor-grab") : ""}`}
              >
                {ready ? (
                  <div className="flex w-max min-w-full flex-col items-center" style={{ padding: `0 ${area.padX}px` }}>
                    {sheets.map((sheet, index) => {
                      const size = sizeOf(sheet);
                      return (
                      <div
                        key={sheet[0].id}
                        data-slot={sheet[0].id}
                        // In full screen, and on a phone, only the page in view is there, so scrolling cannot reach another.
                        hidden={(presenting || narrow) && !holds(currentId)(sheet)}
                        className="flex shrink-0 snap-start items-center justify-center"
                        style={{ minHeight: Math.max(area.height, size.frame.height) + 2 * area.padY }}
                      >
                      <PreviewSheet
                        cropMarks={!presenting && !narrow}
                        id={sheet[0].id}
                        label={
                          `Page ${number(sheet[0].id)}, from ${fileOf(sheet[0]).name}`
                        }
                        {...size}
                        writtenOnPages={writtenOnPages}
                        pageNumber={number(sheet[0].id)}
                        pageTotal={sheets.length}
                        fileOf={fileOf}
                        chosen={picked ? null : currentId}
                        // Pressing a picture picks the picture, so an added image is let go of.
                        onChoose={(id) => {
                          setSelectedStamp(null);
                          if (id !== currentId) onCurrent(id);
                        }}
                        movable={!disabled && !presenting}
                        unlocked={unlocked}
                        onUnlock={setUnlocked}
                        free={!locked}
                        onPlace={place}
                        onStamps={stamp}
                        onTransferStamp={onMoveStamp && transferStamp}
                        onMovePicture={onMovePicture && ((fromId, toId) => movePictureTo(toId, pageOf(fromId)))}
                        onRemovePicture={onMovePicture && removePicture}
                        selectedStamp={selectedStamp}
                        onSelectStamp={setSelectedStamp}
                        scroller={scroller}
                        marks={matches
                          .map((match, i) => ({ ...match, active: i === active }))
                          .filter((match) => match.pageId === sheet[0].id)}
                      />
                      </div>
                      );
                    })}
                  </div>
                ) : (
                  <p role="status" className="p-4 text-center text-sm">
                    Loading…
                  </p>
                )}
              </div>
              {presenting && !clean && (
                <div role="toolbar" aria-label="Full screen tools" className={`absolute z-10 flex items-center rounded-[8px] bg-surface p-1 shadow-sheet ${narrow ? "left-1/2 top-3 w-max -translate-x-1/2" : "right-3 top-3"}`}>
                  {button("Zoom out", "−", zoom > ZOOMS[0], zoomOut, tool)}
                  <span className="flex min-w-14 items-center justify-center text-sm font-medium">{Math.round(zoom * 100)}%</span>
                  {button("Zoom in", "+", zoom < ZOOMS.at(-1), zoomIn, tool)}
                  <button type="button" className={`${tool} px-3`} aria-label="Fit page" title="Fit page" onClick={() => changeZoom(1)}>
                    Fit
                  </button>
                  <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />
                  <button type="button" className={tool} aria-label="Clear display" title="Clear display: hide the buttons and facts (H)" onClick={() => setClean(true)}>
                    <HideUiIcon size={18} />
                  </button>
                  <button type="button" className={tool} aria-label="Exit fullscreen" title="Exit fullscreen (Esc)" onClick={togglePresenting}>
                    <ExitFullscreenIcon size={18} />
                  </button>
                </div>
              )}
              {!narrow && !(presenting && clean) && button("Previous page", <ChevronLeftIcon size={22} />, at > 0, () => goTo(at - 1), `${round} left-2 min-[900px]:left-4`)}
              {!narrow && !(presenting && clean) && button("Next page", <ChevronRightIcon size={22} />, at < sheets.length - 1, () => goTo(at + 1), `${round} right-5 min-[900px]:right-6`)}
              {narrow && !presenting && (
                <button
                  type="button"
                  className="absolute bottom-3 right-3 z-10 flex size-10 items-center justify-center rounded-full bg-surface text-ink shadow-sheet"
                  aria-label="Enter fullscreen"
                  onClick={togglePresenting}
                >
                  <FullscreenIcon size={18} />
                </button>
              )}
            </div>
            <div hidden={presenting || narrow} className="relative shrink-0">
              <label className="flex h-14 shrink-0 items-center justify-center gap-2 whitespace-nowrap text-sm font-medium">
                <span className="select-none">Page</span>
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
                <span className="select-none">of {sheets.length}</span>
              </label>
            </div>
          </div>

          {!narrow && (
          <aside
            hidden={presenting}
            aria-label="Page tools"
            className="flex min-h-0 shrink-0 flex-col px-3 pb-3 min-[900px]:p-4"
          >
            <div className="relative flex min-h-0 flex-1 flex-col">
              <div className="flex min-h-0 flex-1 flex-col rounded bg-surface">
                <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4 [&>*]:shrink-0">
                  <div className="flex flex-col gap-3">
                    <h2 id="preview-page" className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap font-display text-base font-bold leading-tight text-ink">
                      <span>Page {pageNumber}</span>
                      <span className="font-sans text-xs font-normal text-muted">of {sheets.length}</span>
                    </h2>
                    {/* The rotate buttons, in a row of their own under the title. */}
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" className={turn} aria-label="Rotate left" title="Rotate left" disabled={disabled} onClick={() => rotate(currentId, -90)}>
                        <RotateLeftIcon size={18} />
                      </button>
                      <button type="button" className={turn} aria-label="Rotate right" title="Rotate right" disabled={disabled} onClick={() => rotate(currentId, 90)}>
                        <RotateRightIcon size={18} />
                      </button>
                    </div>
                  </div>
                  <ShapeSelect stacked value={sheets[at][0].orientation ?? ""} disabled={disabled} onChange={(orientation) => shape(currentId, orientation)} />
                {pictureSection}
                {imageSection}
                  {onMoveTo && sheets.length > 1 && <MoveTo stacked total={sheets.length} disabled={disabled} className={ctl} onMove={send} />}
                  {/* Full width, but grey like the other tools so it does not shout. */}
                  {!picked && !hasPicture && (
                    <button
                      type="button"
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-tint text-sm font-semibold text-ink transition-colors duration-150 hover:bg-well/60 disabled:opacity-40 pointer-coarse:h-14"
                      title={isImage ? "Add an image on top of this picture" : "Add an image on top of this PDF page"}
                      disabled={disabled || !ready}
                      onClick={() => addInput.current.click()}
                    >
                      <ImagePlusIcon size={18} />
                      Add image
                    </button>
                  )}
                </div>
                {onDelete && (
                  <div className="shrink-0 border-t border-line px-4 py-1">
                    <button
                      type="button"
                      className="flex h-12 w-full items-center justify-center gap-2 rounded text-sm font-medium text-muted transition-colors duration-150 hover:text-[#d93025] focus-visible:text-[#d93025] disabled:opacity-40 dark:hover:text-[#f28b82] dark:focus-visible:text-[#f28b82] pointer-coarse:h-14"
                      title="Delete this page"
                      disabled={disabled}
                      onClick={removePage}
                    >
                      <TrashIcon size={16} />
                      Delete page
                    </button>
                  </div>
                )}
              </div>
            </div>
          </aside>
          )}
        </div>

        {narrow && phoneBar}

        <input
          ref={pagesInput}
          type="file"
          multiple
          hidden
          data-testid="preview-pages-input"
          accept={FILE_ACCEPT}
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
          multiple
          accept={IMAGE_ACCEPT}
          onChange={(event) => {
            const picked = Array.from(event.target.files);
            event.target.value = "";
            if (picked.length > 0) addImages(picked);
          }}
        />

        {/* Always present, so that screen readers hear each new message. */}
        <div role="status" className={`pointer-events-none absolute inset-x-0 flex justify-center ${narrow ? (presenting ? "bottom-20" : "bottom-40 short:bottom-28") : "bottom-20"}`}>
          {notice && (
            <p className="pointer-events-auto flex items-center gap-2 rounded bg-ink px-2.5 py-1 text-xs text-surface shadow-sheet">
              {notice.text}
              {canUndo && notice.text !== "Change undone" && (
                <button title="Undo the last change" type="button"
                  // Room to tap without making the message taller.
                  className="font-medium underline pointer-coarse:-my-3 pointer-coarse:py-3 phone:min-w-10" onClick={takeBack}>
                  Undo
                </button>
              )}
            </p>
          )}
        </div>
        {!narrow && presenting && clean && cleanHint && (
          <p role="status" className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 select-none rounded-full bg-ink/80 px-3 py-1 text-xs text-surface">
            Press H or double-click to bring the buttons back
          </p>
        )}
        {narrow && presenting && !clean && phonePager}
        {/* A tap brings the controls back, which a screen reader or keyboard may not be able to give. Seen only when focused. */}
        {narrow && presenting && clean && (
          <button type="button" className="pointer-events-none absolute left-1/2 top-3 z-10 h-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-surface px-4 text-sm font-semibold text-ink opacity-0 shadow-sheet focus-visible:pointer-events-auto focus-visible:opacity-100" onClick={() => setClean(false)}>
            Show controls
          </button>
        )}
        {!narrow && presenting && !clean && (
          <div role="status" className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-col items-start gap-1.5 px-5 min-[900px]:px-6">
            <p className="flex max-w-full select-none items-center gap-3 rounded-full bg-ink/80 px-4 py-1.5 text-sm text-surface shadow-sheet">
              <span className="font-medium">
                Page {number(currentId)} of {sheets.length}
              </span>
              <span className="truncate opacity-75">{fileOf(current).name}</span>
            </p>
            {hint && <p className="rounded-full bg-ink/80 px-3 py-1 text-xs text-surface">← → change page · Esc leaves full screen</p>}
          </div>
        )}
        {narrow && layoutSheet}
        {narrow && moveSheet}
      </div>
    </dialog>
  );
}
