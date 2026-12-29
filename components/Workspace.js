"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { rectSortingStrategy, SortableContext, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { buildFiles } from "@/lib/build-pdf";
import { sizeWarnings } from "@/lib/limits";
import { OcrUnavailable } from "@/lib/ocr";
import { cacheOcr, registerServiceWorker } from "@/lib/offline";
import { fileLetter } from "@/lib/letters";
import { findDuplicate } from "@/lib/duplicates";
import { IMAGE_ACCEPT } from "@/lib/image-types";
import FooterPopup from "./FooterPopup";
import { commit, createHistory, redo, undo } from "@/lib/history";
import { DEFAULT_IMAGE_OPTIONS, layoutFor, references, sheetFor } from "@/lib/layout";
import { isDocument } from "@/lib/convert/index";
import { DOC_NAMES } from "@/lib/convert/index";
import { IMAGE_NAMES } from "@/lib/image-types";
import { NO_PAGE_TEXT } from "@/lib/page-text";
import { FILE_ACCEPT, FILE_NAMES, loadFile, RejectedFile } from "@/lib/load-file";
import { marginKey, pdfInset } from "@/lib/margins";
import { PHONE } from "@/lib/phone";
import { deletePages, insertPages, groupPages, movePage, moveTo, pagesOf, moveStamp, placePage, rotatePages, select, shapePages, stampPage } from "@/lib/pages";
import MoveSheet from "./MoveSheet";
import { liftedPicture } from "@/lib/picture-edit";
import Cat from "./Cat";
import CatTest from "./CatTest";
import Logo from "./Logo";
import AddTile from "./AddTile";
import Tooltips from "./Tooltips";
import CatWheel from "./CatWheel";
import Dropdown from "./Dropdown";
import ExportPanel from "./ExportPanel";
import FoldSection from "./FoldSection";
import ImageOptions from "./ImageOptions";
import CatMenu from "./CatMenu";
import MoveTo from "./MoveTo";
import PagePreview from "./PagePreview";
import { blankPicture, fanOut, framedStamp, frameFor, pictureViewport, stampForPicture, stampFromFile, transferredStamp, turnedPicture } from "@/lib/stamps";
import PageTile, { FILE_DRAG } from "./PageTile";
import { ChevronDownIcon, CloseIcon, ImageMoveIcon, ImagePlusIcon, RedoIcon, RotateLeftIcon, RotateRightIcon, TrashIcon, UndoIcon, ArrowRightIcon, EyeIcon, FilePlusIcon, OrientationIcon } from "./PreviewIcons";
import ShapeSelect from "./ShapeSelect";
import ThemeSelect from "./ThemeSelect";
import SchemeSelect from "./SchemeSelect";
import useCatMode from "./useCatMode";
import useMarquee from "./useMarquee";
import { newId } from "@/lib/ids";

// The action wheel round the cat is hidden for now: set this to true to bring it back.
const CAT_WHEEL = false;
const COLOURS = ["#2563eb", "#d97706", "#059669", "#db2777", "#65a30d", "#0891b2"];

const formatSize = (bytes) =>
  bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

function download({ bytes, name }) {
  const type = name.endsWith(".zip") ? "application/zip" : "application/pdf";
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export default function Workspace() {
  const [history, setHistory] = useState(() => createHistory({ files: [], pages: [] }));
  const { files, pages } = history.present;
  // "auto" until a margin is picked: the PDF's own when it has one, otherwise none.
  const [choices, setChoices] = useState({ ...DEFAULT_IMAGE_OPTIONS, margin: "auto" });
  const [rejected, setRejected] = useState([]);
  const [repeats, setRepeats] = useState([]);
  // Every file added so far, known before the next render, to spot one added twice.
  const addedFiles = useRef([]);
  const [loading, setLoading] = useState(0);
  // Files are being dragged over the page.
  const [dropping, setDropping] = useState(false);
  const dragDepth = useRef(0);
  const catControl = useRef(null);
  // The pause in the cat menu: the cat freezes where it is, and carries on from there.
  const [catPaused, setCatPaused] = useState(false);
  // Whether the cat is about, hibernating or taken away (kept in this browser): see the cat menu in the header.
  const cats = useCatMode(catControl, catPaused);
  const catShown = cats.mode !== null && cats.mode !== "removed";
  // The action wheel round the cat (where the cat is, in page pixels).
  const [wheel, setWheel] = useState(null);
  const wheelOn = useRef(false);
  // `pinned`: opened by a tap or a click (it stays until you choose or press somewhere else). Otherwise the mouse is resting on the cat.
  const openWheel = useCallback((pinned = true) => {
    if (!CAT_WHEEL) return;
    if (wheelOn.current) {
      // already open from a hover: a click pins it
      if (pinned) setWheel((w) => (w ? { ...w, pinned: true } : w));
      return;
    }
    const at = catControl.current?.menu?.(true);
    if (!at) return;
    wheelOn.current = true;
    setWheel({ ...at, pinned });
  }, []);
  const closeWheel = useCallback(() => {
    catControl.current?.menu?.(false);
    wheelOn.current = false;
    setWheel(null);
  }, []);
  const pickCatAction = useCallback((name) => {
    closeWheel();
    const cat = catControl.current;
    if (name === "run") cat?.run?.();
    else if (name === "walk") cat?.play?.("walk");
    else if (name === "sleep") cat?.play?.("bedtime");
    else if (name === "groom") cat?.play?.("lick");
    else if (name === "hop") cat?.play?.("hop");
  }, [closeWheel]);
  // False when the browser has no WebGL: the cat is not drawn, and its room goes.
  const [catWorks, setCatWorks] = useState(true);
  // In the workspace the cat has the free space beside the page actions, and only when it fits there.
  const catZone = useRef(null);
  const ledgeB = useRef(null);
  // More ledges for the cat: the top edge of each block of the page actions (Undo, Add image, ...). They are empty boxes in a layer over the toolbar, kept on the blocks.
  const toolbar = useRef(null);
  const ledgeLayer = useRef(null);
  const blockLedges = useRef(new Map());
  const syncLedges = useCallback(() => {
    const bar = toolbar.current;
    const layer = ledgeLayer.current;
    if (!bar || !layer) return [];
    const base = layer.getBoundingClientRect();
    const alive = new Set();
    for (const control of bar.children) {
      // the cat's finish line on the toolbar: the "Select all" link, or the clear (x) icon once pages are selected. It runs up to it, and never past it
      if (control === layer || control.hidden || !control.hasAttribute("data-cat-run")) continue;
      const r = control.getBoundingClientRect();
      if (r.width < 20) continue;
      let ledge = blockLedges.current.get(control);
      if (!ledge) {
        ledge = document.createElement("div");
        ledge.style.cssText = "position:absolute;height:90px;pointer-events:none;z-index:10";
        layer.appendChild(ledge);
        blockLedges.current.set(control, ledge);
      }
      ledge.style.left = `${r.left - base.left}px`;
      ledge.style.top = `${r.top - base.top - 90}px`;
      ledge.style.width = `${r.width}px`;
      ledge.setAttribute("data-cat-run", "");
      alive.add(control);
    }
    for (const [control, ledge] of blockLedges.current) {
      if (alive.has(control)) continue;
      ledge.style.display = "none";
      blockLedges.current.delete(control);
      ledge.remove();
    }
    return [...blockLedges.current.values()];
  }, []);
  const sheetScroll = useRef(null);
  const [zoneWidth, setZoneWidth] = useState(0);
  // On a phone the cat's room is the gap in the row above the pages, between the count and the link.
  const [phoneZone, setPhoneZone] = useState(null);
  const [phoneZoneWidth, setPhoneZoneWidth] = useState(0);
  useEffect(() => {
    if (!phoneZone) return;
    const observer = new ResizeObserver(([entry]) => setPhoneZoneWidth(entry.contentRect.width));
    observer.observe(phoneZone);
    return () => observer.disconnect();
  }, [phoneZone]);
  const [wide, setWide] = useState(false);
  // The home screen's cat is as tall as the room between the theme switch and the sheet allows, up to its full size.
  const landing = useRef(null);
  const [landingSize, setLandingSize] = useState(1);
  // The cat at work is small enough to walk along the panel's ledge below the theme switch without touching it.
  const [workSize, setWorkSize] = useState(0.7);
  const [reading, setReading] = useState("");
  const [progress, setProgress] = useState("");
  const [exportError, setExportError] = useState("");
  // Page numbers and a watermark for the export, held only while the page is open.
  const [writtenOnPages, setWrittenOnPages] = useState(NO_PAGE_TEXT);
  const [selection, setSelected] = useState(new Set());
  const anchor = useRef(null);
  const colourIndex = useRef(0);
  const insertInput = useRef(null);
  const insertBefore = useRef(null);
  const stampInput = useRef(null);
  const [phone, setPhone] = useState(false);
  // The phone layout, on the same screens as the `phone` variant in the styles.
  const [narrow, setNarrow] = useState(false);
  // On a phone: the button that opened the Move sheet, or null while it is shut.
  const [moveFrom, setMoveFrom] = useState(null);
  const [previewId, setPreviewId] = useState(null);
  // The image just added from the page actions, for the preview that opens on it.
  const [addedStamp, setAddedStamp] = useState(null);
  // The pages the preview is limited to, or null when it covers all of them.
  const [previewOnly, setPreviewOnly] = useState(null);
  // Undo in the preview only reaches changes made there: how much history came before
  // it opened, and how many of its own changes are currently undone.
  const openedAt = useRef(0);
  const [undone, setUndone] = useState(0);

  useEffect(() => {
    registerServiceWorker();
    const query = window.matchMedia("(pointer: coarse) and (max-width: 1023px)");
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener("change", update);
    // An installed app should work offline right away, including OCR.
    window.addEventListener("appinstalled", cacheOcr);
    if (window.matchMedia("(display-mode: standalone)").matches) cacheOcr();
    return () => {
      query.removeEventListener("change", update);
      window.removeEventListener("appinstalled", cacheOcr);
    };
  }, []);

  // Files are never stored, so a refresh loses them. The browser asks first.
  const unsaved = loading > 0 || files.length > 0;
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const change = (next) => setHistory((current) => commit(current, next));
  const changePages = (next) =>
    change((state) => {
      const changed = next(state.pages);
      return changed === state.pages ? state : { ...state, pages: changed };
    });
  const busy = loading > 0 || progress !== "";
  useEffect(() => {
    addedFiles.current = files;
  }, [files]);
  // Taken from the whole workspace, so a split or selected export matches the preview.
  const following = references(pages, files);
  const fileOf = (page) => files.find((file) => file.id === page.fileId);
  // White borders are measured on the first PDF page and those that image pages follow.
  const sources = [
    pages.find((page) => fileOf(page).kind === "pdf"),
    ...[...following.values()].map((like) => like.from),
  ].filter(Boolean);
  const [insets, setInsets] = useState({});
  const wanted = [...new Set(sources.map(marginKey))].join();
  useEffect(() => {
    let cancelled = false;
    for (const page of sources) {
      pdfInset(fileOf(page), page).then((inset) => {
        if (!cancelled) setInsets((known) => ({ ...known, [marginKey(page)]: inset }));
      });
    }
    return () => {
      cancelled = true;
    };
  }, [wanted]);
  // The first of them that has a margin, to offer it and say how wide it is.
  const bordered = sources.find((page) => insets[marginKey(page)]?.some((part) => part > 0.005));
  const pdfMargin = bordered && insets[marginKey(bordered)].map((part, side) => part * following.get(bordered.id).page[side]);
  const own = pdfMargin ? "pdf" : "none";
  const margin = choices.margin === "auto" || (choices.margin === "pdf" && !pdfMargin) ? own : choices.margin;
  const imageOptions = { ...choices, margin };
  // Image pages copy the border when asked to, or when they follow PDF pages with a margin.
  const copies = margin === "pdf" || (imageOptions.pages === "match" && margin !== "none");
  const likes = new Map(
    [...following].map(([id, { page, from }]) => [id, { page, inset: copies && from ? insets[marginKey(from)] : undefined }]),
  );
  // The pages of the output, each holding one thumbnail or several images.
  const isImage = (page) => fileOf(page).kind === "image";
  const sheets = groupPages(pages);
  // Pages that were deleted or undone no longer count as selected.
  const selected = new Set(pages.filter((page) => selection.has(page.id)).map((page) => page.id));

  function dropped({ active, over }) {
    if (!over || active.id === over.id) return;
    changePages((current) => movePage(current, active.id, over.id));
  }
  const pageCount = `${pages.length} ${pages.length === 1 ? "page" : "pages"}`;
  const previewIndex = pages.findIndex((page) => page.id === previewId);
  const previewPages = previewOnly ? pages.filter((page) => previewOnly.has(page.id)) : pages;
  const previewAt = previewPages.findIndex((page) => page.id === previewId);
  const marquee = useMarquee({
    enabled: !busy && pages.length > 0 && previewIndex < 0,
    scroller: sheetScroll,
    selected,
    onSelect: (ids) => {
      setSelected(ids);
      // Shift-click afterwards runs from the first page boxed.
      anchor.current = pages.find((page) => ids.has(page.id))?.id ?? null;
    },
  });

  useEffect(() => {
    function onKeyDown(event) {
      const key = event.key.toLowerCase();
      const command = event.ctrlKey || event.metaKey;
      // The preview, text fields and lists keep their own keys.
      if (previewIndex >= 0 || event.target.matches("input:not([type=file]), textarea, select") || busy) return;

      let action;
      if (command && (key === "z" || key === "y")) {
        action = () => setHistory(key === "y" || event.shiftKey ? redo : undo);
      } else if (command && key === "a" && pages.length > 0) {
        action = () => setSelected(new Set(pages.map((page) => page.id)));
      } else if (!command && !event.altKey && key === "escape") {
        action = () => {
          setSelected(new Set());
        };
      } else if (!command && !event.altKey && selected.size > 0) {
        if (key === "delete" || key === "backspace") action = removeSelected;
        if (key === "p") action = () => openPreview(pages.find((page) => selected.has(page.id)).id);
        if (key === "r") {
          action = () =>
            changePages((current) => rotatePages(current, selected, event.shiftKey ? -90 : 90));
        }
      }
      if (!action) return;
      event.preventDefault();
      action();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  async function addFiles(list, beforeId, allowRepeat = false) {
    const incoming = Array.from(list);
    // "Add anyway" must not clear the other warnings.
    if (!allowRepeat) {
      setRejected([]);
      setRepeats([]);
    }
    setExportError("");
    setLoading((count) => count + 1);
    // One at a time, so the order is kept and memory use stays low.
    for (const [at, file] of incoming.entries()) {
      setReading(`${isDocument(file) ? "Converting" : "Reading"} ${file.name}${incoming.length > 1 ? ` (${at + 1} of ${incoming.length})` : ""}…`);
      try {
        const same = !allowRepeat && (await findDuplicate(file, addedFiles.current));
        if (same) {
          setRepeats((current) => [...current, { id: newId(), file, beforeId, as: same.name }]);
          continue;
        }
        const item = await loadFile(file);
        addedFiles.current = [...addedFiles.current, item];
        if (item.kind === "image") cacheOcr();
        const colour = COLOURS[colourIndex.current++ % COLOURS.length];
        change((state) => ({
          files: [...state.files, { ...item, colour }],
          pages: insertPages(state.pages, pagesOf(item), beforeId),
        }));
      } catch (error) {
        const message = error instanceof RejectedFile ? error.message : "This file could not be read.";
        setRejected((current) => [...current, { id: newId(), name: file.name, message }]);
      }
    }
    setLoading((count) => count - 1);
  }

  function removeFile(item) {
    // The file stays in memory so that Undo can bring it back.
    change((state) => ({
      files: state.files.filter((other) => other.id !== item.id),
      pages: deletePages(
        state.pages,
        new Set(state.pages.filter((page) => page.fileId === item.id).map((page) => page.id)),
      ),
    }));
  }

  // The last tap on a page, to tell a double tap.
  const lastTap = useRef({ id: null, at: 0 });
  function selectPage(id, keys) {
    // Not every phone browser reports a double tap as a double click, so it is counted here.
    if (narrow) {
      const double = lastTap.current.id === id && Date.now() - lastTap.current.at < 400;
      lastTap.current = { id: double ? null : id, at: Date.now() };
      if (double) return openPreview(id);
    }
    setSelected(select(pages, selected, id, anchor.current, keys));
    if (!keys.range) anchor.current = id;
  }

  function sendTo(ids, position) {
    changePages((current) => moveTo(current, ids, position));
    // Shows where it went, once it is there.
    requestAnimationFrame(() =>
      document.querySelector(`[data-tile~="${[...ids][0]}"]`)?.scrollIntoView({ block: "center" }),
    );
  }

  function openPreview(id) {
    // The previewed page stays selected, even if the first click had just cleared it.
    setSelected(new Set([id]));
    if (previewId === null) startPreview();
    setPreviewOnly(null);
    setPreviewId(id);
  }

  function startPreview() {
    openedAt.current = history.past.length;
    setUndone(0);
  }

  function previewSelected() {
    startPreview();
    setPreviewOnly(selected);
    setPreviewId(pages.find((page) => selected.has(page.id)).id);
  }

  // Every page, from the first, leaving the selection as it is.
  function previewAll() {
    startPreview();
    setPreviewOnly(null);
    setPreviewId(pages[0].id);
  }

  function changeInPreview(next) {
    setUndone(0);
    changePages(next);
  }
  // The same, for a change that adds a file too: it gets the whole state.
  function changeStateInPreview(next) {
    setUndone(0);
    change(next);
  }

  function stepHistory(by) {
    setHistory(by > 0 ? redo : undo);
    setUndone((count) => count - by);
  }

  // Browsing the selected pages must not change the selection.
  function stepPreview(id) {
    if (previewOnly) setPreviewId(id);
    else openPreview(id);
  }

  /** A page as shown, the way an added image on it is measured. */
  // A photo page as laid out, measured with its picture turned as it is shown.
  async function sheetOf(page) {
    const bitmap = await createImageBitmap(fileOf(page).file, { imageOrientation: "from-image" });
    const [width, height] = page.rotation % 180 ? [bitmap.height, bitmap.width] : [bitmap.width, bitmap.height];
    bitmap.close();
    return sheetFor(width, height, true, layoutFor(page, imageOptions), likes.get(page.id), page.place);
  }

  async function viewportOf(page) {
    const file = fileOf(page);
    if (file.kind === "pdf") {
      const rendered = await file.rendered.getPage(page.index + 1);
      return rendered.getViewport({ scale: 1, rotation: (rendered.rotate + page.rotation) % 360 });
    }
    return pictureViewport(...(await sheetOf(page)).page);
  }

  // The picture of a page goes onto another page as an added image; the page stays, with a white picture.
  async function applyPictureMove(fromId, toId, stamp, blank) {
    const item = await loadFile(blank);
    // Where the picture was, for an image added to the page later.
    const from = pages.find((page) => page.id === fromId);
    const frame = fileOf(from).blank ? from.frame : frameFor(await sheetOf(from));
    const colour = COLOURS[colourIndex.current++ % COLOURS.length];
    addedFiles.current = [...addedFiles.current, item];
    changeStateInPreview((state) => ({
      ...state,
      files: [...state.files, { ...item, colour, blank: true }],
      // With no stamp the picture is only taken away.
      pages: (stamp ? moveStamp(state.pages, fromId, toId, stamp) : state.pages).map((page) =>
        page.id === fromId ? { ...page, fileId: item.id, rotation: 0, spun: 0, tilt: undefined, flipX: false, flipY: false, frame } : page,
      ),
    }));
  }

  // Takes the picture of the selected page to another page, as an added image, in the same place and size.
  async function movePictureFrom(toId) {
    const page = stampTarget;
    const target = pages.find((other) => other.id === toId);
    if (!page || !target) return;
    try {
      const bitmap = await createImageBitmap(fileOf(page).file, { imageOrientation: "from-image" });
      const [width, height] = page.rotation % 180 ? [bitmap.height, bitmap.width] : [bitmap.width, bitmap.height];
      bitmap.close();
      const { page: [pageWidth, pageHeight], box } = sheetFor(width, height, true, layoutFor(page, imageOptions), likes.get(page.id), page.place);
      // On its page, in thousandths of the page's width, as an added image is kept.
      const placed = {
        id: newId(),
        file: await turnedPicture(fileOf(page).file, page.rotation),
        cx: ((box.x + box.width / 2) / pageWidth) * 1000,
        cy: (1 - (box.y + box.height / 2) / pageHeight) * 1000,
        width: (box.width / pageWidth) * 1000,
        height: (box.height / pageWidth) * 1000,
        turn: 0,
      };
      const moved = transferredStamp(liftedPicture(page, placed), pictureViewport(pageWidth, pageHeight), await viewportOf(target));
      await applyPictureMove(page.id, target.id, moved, await blankPicture(...((page.spun ?? 0) % 180 ? [height, width] : [width, height])));
    } catch {
      setExportError("The picture could not be moved.");
    }
  }

  // Takes every image added on the selected page to another page, in the same place and size on it.
  async function moveImagesTo(toId) {
    const from = stampTarget;
    const target = pages.find((page) => page.id === toId);
    if (!from?.stamps?.length || !target) return;
    try {
      const [source, to] = [await viewportOf(from), await viewportOf(target)];
      const moved = from.stamps.map((stamp) => transferredStamp(stamp, source, to));
      changePages((current) =>
        stampPage(stampPage(current, from.id, []), target.id, [...(current.find((page) => page.id === target.id).stamps ?? []), ...moved]),
      );
    } catch {
      setExportError("The images could not be moved.");
    }
  }

  // A picture dragged from the Files list onto a page goes on that page as an added image.
  function dropFileOn(pageId, fileId) {
    const page = pages.find((other) => other.id === pageId);
    const item = files.find((other) => other.id === fileId);
    if (busy || !page || item?.kind !== "image") return;
    addImagesTo(page, [item.file]);
  }

  // Puts an image on top of the selected page, a PDF page or a picture, then opens the preview to position it.
  const addImageToPage = (list) => addImagesTo(stampTarget, list);
  async function addImagesTo(page, list) {
    const onPicture = isImage(page);
    const made = [];
    const unread = [];
    const sheet = onPicture ? await sheetOf(page) : null;
    const frame = sheet && frameFor(sheet, page.frame, fileOf(page).blank);
    for (const picked of list) {
      try {
        if (onPicture) {
          made.push(framedStamp(await stampForPicture(picked, ...sheet.page), frame));
        } else {
          const pdfPage = await fileOf(page).rendered.getPage(page.index + 1);
          made.push(await stampFromFile(picked, pdfPage, page.rotation));
        }
      } catch {
        unread.push(picked);
      }
    }
    if (made.length > 0) {
      // The preview opens with the new image picked, so its buttons are there at once.
      setAddedStamp(made.at(-1).id);
      openPreview(page.id);
      changeInPreview((current) => stampPage(current, page.id, [...(page.stamps ?? []), ...(onPicture ? made : fanOut(made))]));
    }
    if (unread.length > 0) {
      setRejected(unread.map((picked) => ({ id: newId(), name: picked.name, message: "This image could not be read." })));
    }
  }

  function removeSelected() {
    changePages((current) => deletePages(current, selected));
  }

  async function exportFiles(outputs, details) {
    setExportError("");
    setProgress("Starting…");
    try {
      const sized = await Promise.all(
        outputs.map(async (output) => ({
          ...output,
          pages: await Promise.all(
            output.pages.map(async (page) => {
              const like = following.get(page.id);
              if (!like) return page;
              const inset = copies && like.from ? await pdfInset(fileOf(like.from), like.from) : undefined;
              return { ...page, like: { page: like.page, inset } };
            }),
          ),
        })),
      );
      download(await buildFiles(sized, files, { ...imageOptions, details, pageText: writtenOnPages }, setProgress));
    } catch (error) {
      console.error(error);
      setExportError(
        error instanceof OcrUnavailable ? error.message : "The export failed. Your pages are unchanged.",
      );
    } finally {
      setProgress("");
    }
  }

  function chooseInsert(beforeId) {
    insertBefore.current = beforeId;
    insertInput.current.click();
  }

  // What a converted document left out is told about for as long as the document is added.
  const warnings = [
    ...sizeWarnings(files, phone ? "phone" : "desktop"),
    ...files.flatMap((file) => (file.notes ?? []).map((note) => `${file.name}: ${note}`)),
  ];
  const hasWork = files.length > 0 || history.past.length > 0 || history.future.length > 0;
  useLayoutEffect(() => {
    if (!hasWork) return;
    syncLedges();
  });
  useEffect(() => {
    if (!hasWork || !toolbar.current) return;
    // The cat is aware of every block of the toolbar as it is now: a block that appears (Move to page after a page is picked), goes, or changes its width
    // is a ledge, or stops being one, at once. The ledges' own changes (inside the layer) are not watched, or it would never stop.
    const bar = toolbar.current;
    let frame = 0;
    const sync = (records) => {
      if (records && records.every((record) => ledgeLayer.current?.contains(record.target))) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        watch();
        syncLedges();
      });
    };
    const sizes = new ResizeObserver(() => sync());
    const watch = () => {
      sizes.disconnect();
      sizes.observe(bar);
      for (const child of bar.children) sizes.observe(child);
    };
    const changes = new MutationObserver(sync);
    changes.observe(bar, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "hidden", "class", "style"] });
    watch();
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      changes.disconnect();
    };
  }, [hasWork, syncLedges, narrow]);
  useEffect(() => {
    if (hasWork) return;
    const fit = () => {
      const sheet = landing.current;
      const switcher = document.querySelector('[data-appearance]');
      if (!sheet || !switcher) return;
      // the cat stands on the sheet's top edge and is about 100 units tall with its ears (its canvas is 128, with room above it that is empty; a little less on small screens); it has to stay below the theme switch
      const room = sheet.getBoundingClientRect().top - switcher.getBoundingClientRect().bottom - 6;
      const full = 100 * (window.matchMedia("(max-width: 639px)").matches ? 0.9 : 1);
      const size = Math.min(1, Math.max(0.5, Math.floor((room / full) * 20) / 20));
      setLandingSize(size);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [hasWork]);
  useEffect(() => {
    if (!hasWork) return;
    const fit = () => {
      const ledge = ledgeB.current;
      const switcher = document.querySelector('[data-appearance]');
      if (!ledge || !switcher) return;
      // the cat stands on the panel's top edge and is 128 units tall; it fits between that edge and the theme switch, with its head a little behind the switch
      const room = ledge.getBoundingClientRect().bottom - switcher.getBoundingClientRect().bottom + 16;   // a little of the cat goes behind the switch
      setWorkSize(Math.min(0.7, Math.max(0.4, Math.floor((room / 128) * 20) / 20)));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [hasWork]);

  // Whether the side panel is beside the pages, and how much room the cat has beside the page actions.
  useEffect(() => {
    const query = window.matchMedia("(min-width: 900px)");
    const update = () => setWide(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    const query = window.matchMedia(PHONE);
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!hasWork || !catZone.current) return;
    const observer = new ResizeObserver(([entry]) => setZoneWidth(entry.contentRect.width));
    observer.observe(catZone.current);
    return () => observer.disconnect();
  }, [hasWork, narrow]);
  // Buttons: bordered, on the surface. `bare` ones sit inside a bordered group.
  const ctl =
    "inline-flex h-10 items-center justify-center whitespace-nowrap rounded border border-control bg-surface px-3 text-sm font-medium text-ink hover:bg-tint disabled:opacity-40 disabled:hover:bg-surface pointer-coarse:min-h-11";
  const bare =
    "inline-flex h-full min-w-10 items-center justify-center px-2 text-ink hover:bg-tint disabled:opacity-40 disabled:hover:bg-transparent pointer-coarse:min-w-11";
  const group =
    "flex h-10 shrink-0 items-stretch divide-x divide-line overflow-hidden rounded border border-control bg-surface pointer-coarse:h-11";
  const link =
    "rounded px-1 text-sm font-semibold text-accent-fg underline underline-offset-2 disabled:opacity-40 pointer-coarse:min-h-11 pointer-coarse:px-2";
  const none = busy || selected.size === 0;

  function tile(page) {
    return (
      <PageTile
        key={page.id}
        page={page}
        file={fileOf(page)}
        number={pages.indexOf(page) + 1}
        written={{ settings: writtenOnPages, number: pages.indexOf(page) + 1, total: pages.length }}
        letter={fileLetter(files.indexOf(fileOf(page)))}
        layout={{ ...layoutFor(page, imageOptions), turn: page.orientation }}
        like={likes.get(page.id)}
        place={page.place}
        selected={selected.has(page.id)}
        disabled={busy}
        onSelect={selectPage}
        onInsert={chooseInsert}
        onPreview={openPreview}
        onDelete={(id) => changePages((current) => deletePages(current, new Set([id])))}
        onDropFile={dropFileOn}
        handleDrag={narrow}
      />
    );
  }

  const chooseFiles = (event) => {
    addFiles(event.target.files);
    event.target.value = "";
  };

  const onlyPage = selected.size === 1 ? pages.find((page) => selected.has(page.id)) : undefined;
  const stampTarget = onlyPage;

  const setShape = (ids, orientation) => changePages((current) => shapePages(current, ids, orientation));
  const shapes = new Set(pages.filter((page) => selected.has(page.id)).map((page) => page.orientation ?? ""));

  // ---- The phone's top row, its buttons for the selected pages, and its Move sheet.
  const step =
    "flex size-10 items-center justify-center text-ink disabled:opacity-40";
  const phoneLink = "min-h-10 px-1 text-sm font-semibold underline underline-offset-2 disabled:opacity-40";
  const phoneTop = (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 px-4 pb-2 short:pb-1">
      <div className="flex shrink-0 divide-x divide-line rounded-[10px] bg-surface shadow-sheet">
        <button type="button" className={step} aria-label="Undo" disabled={busy || history.past.length === 0} onClick={() => setHistory(undo)}>
          <UndoIcon />
        </button>
        <button type="button" className={step} aria-label="Redo" disabled={busy || history.future.length === 0} onClick={() => setHistory(redo)}>
          <RedoIcon />
        </button>
      </div>
      <p aria-live="polite" className="shrink-0 whitespace-nowrap text-sm font-medium">
        {selected.size === 0 ? pageCount : `${selected.size} selected`}
      </p>
      {/* The cat stands on the top edge of the sheet, below this row. */}
      <div ref={setPhoneZone} aria-hidden className="relative min-w-0 flex-1 self-stretch tablet:order-last tablet:w-28 tablet:flex-none">
        {phoneZoneWidth >= 48 && catShown && (
          <Cat mode="roam" intro={false} routine="phone" size={0.5} hibernating={cats.mode === "hibernating"} onWake={cats.woken} paused={catPaused} controlRef={catControl} className="absolute inset-x-0 -bottom-2 z-10 short:-bottom-1" />
        )}
      </div>
      {selected.size === 0 ? (
        <button type="button" className={phoneLink} disabled={busy || pages.length === 0} onClick={() => setSelected(new Set(pages.map((page) => page.id)))}>
          Select all
        </button>
      ) : (
        <button type="button" className={phoneLink} disabled={busy} onClick={() => setSelected(new Set())}>
          Clear
        </button>
      )}
    </div>
  );
  const action = "flex h-[50px] w-full short:h-11 short:min-w-[76px] short:flex-1 short:shrink-0 flex-col items-center justify-center gap-0.5 rounded-[10px] bg-tint px-0.5 text-center text-[11px] font-medium leading-tight text-ink disabled:opacity-40";
  const face = (icon, label) => (
    <span className="flex flex-col items-center gap-0.5 whitespace-nowrap">
      {icon}
      {label}
    </span>
  );
  const button = (label, icon, disabled, onClick, popup) => (
    <button type="button" className={action} aria-haspopup={popup} disabled={disabled} onClick={onClick}>
      {face(icon, label)}
    </button>
  );
  const phoneActions = (
    <div role="toolbar" aria-label="Page actions" className="grid grid-cols-4 gap-1.5 tablet:!grid-cols-8 [@media(max-height:639px)]:max-h-[82px] [@media(max-height:639px)]:overflow-y-auto short:!flex short:!max-h-none short:overflow-x-auto">
      {button("Rotate left", <RotateLeftIcon />, none, () => changePages((current) => rotatePages(current, selected, -90)))}
      {button("Rotate right", <RotateRightIcon />, none, () => changePages((current) => rotatePages(current, selected, 90)))}
      <Dropdown
        ariaLabel="Orientation"
        title=""
        className={`${action} !justify-center`}
        icon={face(<OrientationIcon size={18} />, "Orientation")}
        value={shapes.size > 1 ? "mixed" : ([...shapes][0] ?? "")}
        options={[
          { value: "", label: "Auto" },
          { value: "portrait", label: "Portrait" },
          { value: "landscape", label: "Landscape" },
        ]}
        disabled={none}
        onChange={(orientation) => setShape(selected, orientation || undefined)}
      />
      {button("Add image", <ImagePlusIcon size={18} />, busy || !stampTarget, () => stampInput.current.click())}
      {button("Move to", <ArrowRightIcon size={18} />, none, (event) => {
        setMoveFrom(event.currentTarget);
      }, "dialog")}
      {button("Insert after", <FilePlusIcon size={18} />, busy || !stampTarget, () => chooseInsert(pages[pages.indexOf(stampTarget) + 1]?.id ?? null))}
      {button("Preview", <EyeIcon size={18} />, busy, previewSelected)}
      {button("Delete", <TrashIcon />, none, removeSelected)}
    </div>
  );
  const moveSheet = moveFrom && selected.size > 0 && (
    <MoveSheet
      title={selected.size === 1 ? `Move page ${pages.indexOf(stampTarget) + 1} to` : `Move ${selected.size} pages to`}
      total={sheets.length}
      opener={moveFrom}
      onClose={() => setMoveFrom(null)}
      onMove={(position) => sendTo(selected, position)}
    />
  );


  return (
    <>
    <Tooltips />
    <main
      className={`mx-auto flex w-full max-w-[100rem] flex-col px-4 pb-0 lg:px-12 ${hasWork ? "min-h-dvh gap-2 min-[900px]:h-dvh phone:h-dvh phone:min-h-0 phone:overflow-hidden phone:pt-[env(safe-area-inset-top)]" : "h-dvh gap-4 [@media(max-height:640px)]:gap-2 phone:!h-auto phone:min-h-dvh phone:!gap-2 phone:pl-[max(1rem,env(safe-area-inset-left))] phone:pr-[max(1rem,env(safe-area-inset-right))] phone:pt-[env(safe-area-inset-top)] phone:pb-[env(safe-area-inset-bottom)]"}`}
      // Only files are caught here, so that text can still be dropped into a text box.
      onDragEnter={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        dragDepth.current += 1;
        setDropping(true);
      }}
      onDragLeave={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDropping(false);
      }}
      onDragOver={(event) => event.dataTransfer.types.includes("Files") && event.preventDefault()}
      onDrop={(event) => {
        dragDepth.current = 0;
        setDropping(false);
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        if (!progress) addFiles(event.dataTransfer.files);
      }}
    >
      {marquee && (
        <div aria-hidden className="pointer-events-none absolute z-40 border border-accent-fg bg-accent/15" style={marquee} />
      )}
      {/* Always present, so that screen readers hear each file. */}
      <div role="status" className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-4">
        {loading > 0 && (
          <div className="flex max-w-full items-center gap-2 rounded-lg border border-line bg-surface py-1 pl-2 pr-4 text-sm shadow-sheet">
            <Cat mode="wait" className="h-10 w-16 shrink-0" />
            <span className="truncate">{reading}</span>
          </div>
        )}
      </div>
      <header className={`relative z-20 flex h-14 items-center justify-between gap-3 lg:h-[72px] short:!h-12 ${hasWork ? "" : "[@media(max-height:640px)]:h-11 [@media(max-height:640px)]:lg:h-11"}`}>
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <h1 className="shrink-0"><span className="sr-only">PDF minikit</span><Logo className="h-8 lg:h-9" /></h1>
          <CatTest controlRef={catControl} />
        </div>
        <div className="flex shrink-0 items-center gap-4">
          {hasWork && <p className="text-xs text-muted lg:text-sm max-sm:hidden">Files never leave your device</p>}
          {/* One pill: the accent button, a divider, and the theme buttons. The accent panel opens from it. */}
          <div data-appearance className="relative z-30 flex h-10 shrink-0 items-center rounded-full bg-[color-mix(in_oklab,var(--surface)_55%,transparent)] p-1 pointer-coarse:min-[900px]:h-[52px] phone:!h-8 phone:p-0">
            <SchemeSelect />
            <span aria-hidden className="mx-1 h-[18px] w-px bg-line" />
            <ThemeSelect />
          </div>
        </div>
      </header>

      {!hasWork && (
        // The cat sits on the top edge of the sheet, so the sheet needs room above it.
        <div ref={landing} className={`relative flex min-h-0 flex-1 phone:!flex-[1_0_auto] ${catWorks && cats.mode !== "removed" ? "mt-[3.25rem] lg:mt-[3.25rem] [@media(max-height:640px)]:mt-[3.25rem] [@media(max-height:640px)]:lg:mt-[3.25rem]" : "mt-4"}`}>
          {/* As wide as the sheet, so the cat can walk along its edge and never past it. */}
          {catShown && <Cat mode="roam" size={landingSize} paused={catPaused} hibernating={cats.mode === "hibernating"} onWake={cats.woken} onAvailable={setCatWorks} onTap={() => openWheel(true)} onHover={() => openWheel(false)} controlRef={catControl} className="absolute inset-x-0 bottom-full z-10" />}
          {wheel && <CatWheel anchor={wheel} pinned={wheel.pinned} hop={!!catControl.current?.canHop?.()} onPick={pickCatAction} onClose={closeWheel} />}
          <div
            className={`@container relative flex flex-1 flex-col justify-center gap-5 bg-surface px-7 shadow-sheet lg:gap-7 lg:px-28 [@media(max-height:640px)]:gap-3 [@media(max-height:640px)]:lg:gap-3 phone:px-6 phone:py-12 ${
              dropping ? "outline-2 -outline-offset-8 outline-dashed outline-accent-fg" : ""
            }`}
          >
            <span aria-hidden className="absolute left-2.5 top-2.5 size-6 border-b border-r border-line lg:left-6 lg:top-6 lg:size-7 [@media(max-height:640px)]:size-4" />
            <span aria-hidden className="absolute right-2.5 top-2.5 size-6 border-b border-l border-line lg:right-6 lg:top-6 lg:size-7 [@media(max-height:640px)]:size-4" />
            <span aria-hidden className="absolute bottom-2.5 left-2.5 size-6 border-r border-t border-line lg:bottom-6 lg:left-6 lg:size-7 [@media(max-height:640px)]:size-4" />
            <span aria-hidden className="absolute bottom-2.5 right-2.5 size-6 border-l border-t border-line lg:bottom-6 lg:right-6 lg:size-7 [@media(max-height:640px)]:size-4" />
            {/* A phone's own words and controls. */}
            <div className="hidden flex-col items-center text-center phone:flex">
              <h2 className="font-display text-4xl font-bold leading-[1.1] tracking-[-0.02em]">
                Add your <br />
                pages.
              </h2>
              <p className="mt-4 max-w-xs text-sm text-muted">Merge and split confidential PDFs in your browser. Nothing is uploaded.</p>
              <label className="mt-6 w-full cursor-pointer tablet:max-w-sm">
                <input type="file" multiple accept={FILE_ACCEPT} className="peer sr-only" disabled={progress !== ""} onChange={chooseFiles} />
                <span className="flex h-[52px] items-center justify-center gap-3 rounded-[10px] bg-accent text-[15px] font-semibold text-on-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent-fg">
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  Choose files
                </span>
              </label>
              <div className="mt-4 flex w-full items-center gap-3 rounded-[10px] border-2 border-accent-fg bg-tint px-3 py-2.5 text-left text-[13px] leading-snug tablet:max-w-sm">
                <svg viewBox="0 0 24 24" className="size-6 shrink-0 text-accent-fg" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <rect x="5" y="10.5" width="14" height="10" rx="2" />
                  <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
                </svg>
                <p>
                  <strong className="block font-semibold">Files never leave your device.</strong>
                  Turn off Wi-Fi and try it.
                </p>
              </div>
              <ul aria-label="What you can add" className="mt-4 flex flex-wrap justify-center gap-1.5 text-xs">
                {["PDF", "Documents", "Photos"].map((kind) => (
                  <li key={kind} className="rounded-full bg-tint px-2.5 py-1">
                    {kind}
                  </li>
                ))}
              </ul>
              <details className="group mt-1 w-full tablet:max-w-sm">
                <summary className="flex min-h-10 cursor-pointer list-none items-center justify-center gap-1 text-xs text-muted [&::-webkit-details-marker]:hidden">
                  <span className="group-open:hidden">All formats</span>
                  <span className="hidden group-open:inline">Hide formats</span>
                  <span aria-hidden className="flex group-open:rotate-180">
                    <ChevronDownIcon size={14} />
                  </span>
                </summary>
                <dl className="border-t border-line pt-3 text-left text-[11px] leading-relaxed">
                  <dt className="font-semibold">Documents</dt>
                  <dd className="text-muted">PDF, {DOC_NAMES.replace(" and ", ", ")}</dd>
                  <dt className="mt-2 font-semibold">Images</dt>
                  <dd className="text-muted">{IMAGE_NAMES.replace(" and ", ", ")}</dd>
                </dl>
              </details>
            </div>
            <div className="contents phone:hidden">
            <h2 className="whitespace-nowrap font-display font-bold leading-[1.05] tracking-[-0.02em]" style={{ fontSize: "min(7.5rem, calc(100cqw / 10.6), 11vh)" }}>
              Drop your pages here.
            </h2>
            <p className="max-w-2xl text-base text-muted lg:text-lg">Merge and split confidential PDFs in your browser. Nothing is uploaded.</p>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-5 [@media(max-height:640px)]:flex-row [@media(max-height:640px)]:flex-wrap [@media(max-height:640px)]:items-center [@media(max-height:640px)]:gap-x-4 [@media(max-height:640px)]:gap-y-2">
              <label className="shrink-0 cursor-pointer">
                <input
                  type="file"
                  multiple
                  accept={FILE_ACCEPT}
                  className="peer sr-only"
                  disabled={progress !== ""}
                  onChange={chooseFiles}
                />
                <span className="flex h-[52px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-accent px-8 text-[15px] font-semibold text-on-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent-fg lg:h-14 lg:text-base">
                  Choose files
                </span>
              </label>
              <span className="max-w-xl text-xs text-muted lg:text-[13px]">{FILE_NAMES}. Documents are turned into PDF pages.</span>
            </div>
            </div>
          </div>
        </div>
      )}

      {repeats.length > 0 && (
        <ul role="alert" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          {repeats.map((repeat) => {
            const dismiss = () => setRepeats((current) => current.filter((other) => other !== repeat));
            return (
              <li key={repeat.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="min-w-0 flex-1">
                  <strong>{repeat.file.name}:</strong> not added, because this file is already here
                  {repeat.as !== repeat.file.name && ` as ${repeat.as}`}.
                </span>
                <button title="Add this file again, as a second copy"
                  type="button"
                  className="underline disabled:opacity-40 pointer-coarse:min-h-11"
                  disabled={progress !== ""}
                  onClick={() => {
                    dismiss();
                    addFiles([repeat.file], repeat.beforeId, true);
                  }}
                >
                  Add anyway
                </button>
                <button title="Hide this message" type="button" className="underline pointer-coarse:min-h-11" onClick={dismiss}>
                  Dismiss
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {rejected.length > 0 && (
        <ul role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          {rejected.map((entry) => (
            <li key={entry.id}>
              <strong>{entry.name}:</strong> {entry.message}
            </li>
          ))}
          <li className="flex justify-end">
            <button title="Hide this message" type="button" className="underline pointer-coarse:min-h-11 pointer-coarse:min-w-11" onClick={() => setRejected([])}>
              Dismiss
            </button>
          </li>
        </ul>
      )}

      <input
        ref={insertInput}
        type="file"
        multiple
        hidden
        data-testid="insert-input"
        accept={FILE_ACCEPT}
        onChange={(event) => {
          addFiles(event.target.files, insertBefore.current);
          event.target.value = "";
        }}
      />

      <input
        ref={stampInput}
        type="file"
        hidden
        data-testid="toolbar-stamp-input"
        multiple
        accept={IMAGE_ACCEPT}
        onChange={(event) => {
          const picked = Array.from(event.target.files);
          event.target.value = "";
          if (picked.length > 0 && stampTarget) addImageToPage(picked);
        }}
      />
      {warnings.length > 0 && (
        <ul role="status" className="rounded-lg border phone:max-h-28 phone:shrink-0 phone:overflow-y-auto border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          {warnings.map((warning, i) => (
            <li key={i}>{warning}</li>
          ))}
        </ul>
      )}

      {hasWork && (
        <div className="flex flex-col gap-5 min-[900px]:min-h-0 min-[900px]:flex-1 min-[900px]:flex-row phone:-mx-4 phone:min-h-0 phone:flex-1 phone:!flex-col phone:gap-0">
          <section aria-label="Pages" className="flex min-w-0 flex-col min-[900px]:min-h-0 min-[900px]:flex-1 phone:min-h-0 phone:flex-1">
            {narrow ? phoneTop : (
            <div className="flex items-end gap-3">
              <div ref={toolbar} role="toolbar" aria-label="Page actions" className="relative mb-3 flex shrink-0 flex-nowrap items-center gap-2 max-[899px]:min-w-0 max-[899px]:shrink max-[899px]:flex-wrap [&>*]:shrink-0">
                <div ref={ledgeLayer} aria-hidden className="pointer-events-none absolute inset-0 max-[899px]:hidden" />
                <div className={group}>
                  <button type="button" className={bare} aria-label="Undo" title="Undo" disabled={busy || history.past.length === 0} onClick={() => setHistory(undo)}>
                    <UndoIcon />
                  </button>
                  <button type="button" className={bare} aria-label="Redo" title="Redo" disabled={busy || history.future.length === 0} onClick={() => setHistory(redo)}>
                    <RedoIcon />
                  </button>
                </div>
                {selected.size === 0 ? (
                  <>
                    <span aria-hidden className="px-1 text-sm font-medium">
                      {pageCount}
                    </span>
                    <button data-cat-run type="button" className={link} disabled={busy || pages.length === 0} onClick={() => setSelected(new Set(pages.map((page) => page.id)))}>
                      Select all
                    </button>
                  </>
                ) : (
                  <>
                    <div className={group}>
                      <button type="button" className={bare} aria-label="Rotate left" title="Rotate left" disabled={none} onClick={() => changePages((current) => rotatePages(current, selected, -90))}>
                        <RotateLeftIcon />
                      </button>
                      <button type="button" className={bare} aria-label="Rotate right" title="Rotate right" disabled={none} onClick={() => changePages((current) => rotatePages(current, selected, 90))}>
                        <RotateRightIcon />
                      </button>
                      <button type="button" className={bare} aria-label={selected.size > 1 ? "Delete pages" : "Delete page"} title={selected.size > 1 ? "Delete pages" : "Delete page"} disabled={none} onClick={removeSelected}>
                        <TrashIcon />
                      </button>
                    </div>
                    <ShapeSelect
                      compact
                      count={selected.size}
                      value={shapes.size > 1 ? null : ([...shapes][0] ?? "")}
                      disabled={none}
                      onChange={(orientation) => setShape(selected, orientation)}
                    />
                    <button
                      type="button"
                      className={`${ctl} w-11 !px-0`}
                      disabled={busy || !stampTarget}
                      title={stampTarget ? "Add image to page" : "Select one page to add an image to it"}
                      aria-label="Add image to page"
                      onClick={() => stampInput.current.click()}
                    >
                      <ImagePlusIcon size={18} />
                    </button>
                    {/* The images added on the page if it has any, otherwise the page's own picture. */}
                    {stampTarget && pages.length > 1 && (stampTarget.stamps?.length > 0 || (isImage(stampTarget) && !fileOf(stampTarget).blank)) && (
                      <Dropdown
                        ariaLabel="Move image to page"
                        title={
                          stampTarget.stamps?.length > 0
                            ? "Move the images added on the selected page to another page"
                            : "Move the selected page's picture to another page as an added image, leaving this page white"
                        }
                        className="h-10 w-11 rounded border border-control bg-surface px-0 text-ink hover:bg-tint disabled:opacity-40 disabled:hover:bg-surface pointer-coarse:min-h-11"
                        value=""
                        icon={<ImageMoveIcon size={18} />}
                        placeholder="Move image to…"
                        disabled={busy}
                        options={pages.filter((page) => page.id !== stampTarget.id).map((page) => ({ value: page.id, label: `Page ${pages.indexOf(page) + 1}` }))}
                        onChange={stampTarget.stamps?.length > 0 ? moveImagesTo : movePictureFrom}
                      />
                    )}
                    <MoveTo total={sheets.length} disabled={none} onMove={(position) => sendTo(selected, position)} />
                    <span aria-hidden className="px-1 text-sm font-semibold">
                      {selected.size} selected
                    </span>
                    <button
                      type="button"
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-accent-fg hover:bg-tint disabled:opacity-40 pointer-coarse:h-11 pointer-coarse:w-11"
                      disabled={none}
                      data-cat-run
                      title="Clear the selection"
                      aria-label="Clear selection"
                      onClick={() => setSelected(new Set())}
                    >
                      <CloseIcon size={16} />
                    </button>
                  </>
                )}
                {/* Always present, so that screen readers hear the count change. */}
                <span aria-live="polite" className="sr-only">
                  {selected.size} selected of {pageCount}
                </span>
              </div>
              {/* The cat's ledge: always the same width (wider on big screens, so it has room to walk), at the right end of the row, so that selecting pages does not change it. The actions wrap in the room beside it. */}
              <div ref={catZone} aria-hidden className="relative ml-auto h-0 w-72 min-w-0 shrink max-[899px]:hidden">
                {wide && zoneWidth >= 180 && catShown && (
                  <Cat mode="roam" intro={false} routine="work" size={workSize} hibernating={cats.mode === "hibernating"} onWake={cats.woken} ceiling={() => document.querySelector('[data-appearance]')} paused={catPaused} onTap={() => openWheel(true)} onHover={() => openWheel(false)} controlRef={catControl} ledges={() => [ledgeB.current, ...syncLedges()]} className="absolute inset-x-0 bottom-full z-10" />
                )}
                {wheel && <CatWheel anchor={wheel} pinned={wheel.pinned} hop={!!catControl.current?.canHop?.()} onPick={pickCatAction} onClose={closeWheel} />}
              </div>
            </div>
            )}

            <div className="relative min-h-0 flex-1 bg-surface shadow-sheet">
              <span aria-hidden className="pointer-events-none absolute max-[899px]:hidden phone:hidden left-2.5 top-2.5 z-10 size-4 border-b border-r border-control" />
              <span aria-hidden className="pointer-events-none absolute max-[899px]:hidden phone:hidden right-2.5 top-2.5 z-10 size-4 border-b border-l border-control" />
              <span aria-hidden className="pointer-events-none absolute max-[899px]:hidden phone:hidden bottom-2.5 left-2.5 z-10 size-4 border-r border-t border-control" />
              <span aria-hidden className="pointer-events-none absolute max-[899px]:hidden phone:hidden bottom-2.5 right-2.5 z-10 size-4 border-l border-t border-control" />
              <div ref={sheetScroll} data-sheet className="p-3 phone:absolute phone:inset-0 phone:overflow-y-auto phone:overscroll-contain min-[900px]:absolute min-[900px]:inset-0 min-[900px]:overflow-y-auto min-[900px]:overscroll-contain min-[900px]:p-7 phone:!p-3">
                <DndContext
                  id="pages"
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={dropped}
                >
                  <SortableContext items={pages.map((page) => page.id)} strategy={rectSortingStrategy}>
                    <ol className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] items-start gap-3 min-[900px]:gap-3.5 phone:grid-cols-2 phone:!gap-2.5 tablet:!grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] short:!grid-cols-[repeat(auto-fill,minmax(9rem,1fr))]">
                      {pages.map(tile)}
                      <li className="flex">
                        <AddTile
                          total={pages.length}
                          compact={narrow}
              types={FILE_NAMES}
                          disabled={busy}
                          onClick={() => chooseInsert(null)}
                          onDropFiles={(list) => {
                            dragDepth.current = 0;
                            setDropping(false);
                            if (!progress) addFiles(list, null);
                          }}
                        />
                      </li>
                    </ol>
                  </SortableContext>
                </DndContext>
              </div>
            </div>
          </section>

          {/* Beside the sheet on wide screens, below it on small ones, where only the export buttons stay in view. */}
          <aside
            id="panel"
            aria-label="Files and export"
            className="flex flex-col bg-surface shadow-sheet min-[900px]:relative min-[900px]:min-h-0 min-[900px]:w-72 min-[900px]:shrink-0 max-[899px]:contents phone:!contents"
          >
            {/* A second ledge for the cat, along the whole top edge of this panel: it can leap across to it and back, and walk under the theme switch above. */}
            {hasWork && wide && !narrow && <div ref={ledgeB} aria-hidden className="pointer-events-none absolute inset-x-0 bottom-full z-10 max-[899px]:hidden" style={{ height: 90 }} />}
            <ExportPanel pages={pages} sheets={sheets} files={files} selected={selected} busy={busy} onPreview={() => (selected.size > 0 ? previewSelected() : previewAll())} onExport={exportFiles} progress={progress} failure={exportError} phone={narrow} actions={phoneActions} pageTextValue={writtenOnPages} onPageText={setWrittenOnPages}>
              <FoldSection name="files" title={`Files (${files.length})`} defaultOpen>
                <ul className="space-y-3 px-4 pb-4">
                  {files.map((item, index) => (
                    <li
                      key={item.id}
                      aria-label={item.name}
                      className={`flex items-start gap-2 text-sm ${item.kind === "image" && !busy ? "cursor-grab" : ""}`}
                      // A picture can be dragged onto a page to put it there as an added image.
                      draggable={item.kind === "image" && !busy}
                      title={item.kind === "image" ? "Drag onto a page to add it there as an image" : undefined}
                      onDragStart={(event) => {
                        event.dataTransfer.setData(FILE_DRAG, item.id);
                        event.dataTransfer.effectAllowed = "copy";
                      }}
                    >
                      <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: item.colour }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          <span className="text-muted">{fileLetter(index)} · </span>
                          {item.name}
                        </span>
                        <span className="text-xs text-muted">
                          {item.pageCount} {item.pageCount === 1 ? "page" : "pages"} · {formatSize(item.size)}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="flex size-8 shrink-0 items-center justify-center rounded text-lg leading-none text-muted hover:bg-tint hover:text-ink disabled:opacity-40 pointer-coarse:size-11"
                        aria-label={`Remove ${item.name}`}
                        title="Remove"
                        disabled={busy}
                        onClick={() => removeFile(item)}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              </FoldSection>

              <FoldSection name="layout" title="Page layout">
                <div className="px-4 pb-4">
                  <ImageOptions
                    options={imageOptions}
                    hasImages={pages.some((page) => files.find((item) => item.id === page.fileId).kind === "image")}
                    hasPdf={pages.some((page) => files.find((item) => item.id === page.fileId).kind === "pdf")}
                    disabled={busy}
                    pdfMargin={pdfMargin}
                    // Changing another setting must not count as picking a margin.
                    onChange={(next) => setChoices(next.margin === margin ? { ...next, margin: choices.margin } : next)}
                  />
                </div>
              </FoldSection>
            </ExportPanel>
          </aside>
        </div>
      )}

      {narrow && moveSheet}

      {previewIndex >= 0 && (
        <PagePreview
          pages={previewPages}
          files={files}
          layout={imageOptions}
          writtenOnPages={writtenOnPages}
          likes={likes}
          currentId={previewId}
          number={(id) => pages.findIndex((page) => page.id === id) + 1}
          note={previewOnly ? `${previewAt + 1} of ${previewPages.length} selected` : ""}
          disabled={busy}
          onCurrent={stepPreview}
          canUndo={!busy && history.past.length > openedAt.current}
          canRedo={!busy && undone > 0}
          onUndo={() => stepHistory(-1)}
          onRedo={() => stepHistory(1)}
          onShape={(id, orientation) => {
            setUndone(0);
            setShape(new Set([id]), orientation);
          }}
          onReplacePage={(next) => changeInPreview((current) => current.map((page) => (page.id === next.id ? next : page)))}
          onPlace={(id, place) => changeInPreview((current) => placePage(current, id, place))}
          onStamps={(id, stamps) => changeInPreview((current) => stampPage(current, id, stamps))}
          onMoveStamp={(fromId, toId, stamp) => changeInPreview((current) => moveStamp(current, fromId, toId, stamp))}
          onMovePicture={applyPictureMove}
          onRotate={(id, degrees) => changeInPreview((current) => rotatePages(current, new Set([id]), degrees))}
          // A preview of selected pages is not the real order, so it cannot be changed there.
          onMove={
            previewOnly
              ? undefined
              : (fromId, toId) => changeInPreview((current) => movePage(current, fromId, toId))
          }
          // New pages go after the page being looked at. A preview of only the selected
          // pages would not show them, so it cannot add any.
          onAddPages={
            previewOnly
              ? undefined
              : (list, afterId) => {
                  const next = pages[pages.findIndex((page) => page.id === afterId) + 1];
                  addFiles(list, next?.id);
                }
          }
          problems={[
            ...rejected.map((entry) => ({
              text: `${entry.name}: ${entry.message}`,
              actions: [{ label: "Dismiss", run: () => setRejected((current) => current.filter((other) => other !== entry)) }],
            })),
            ...repeats.map((entry) => ({
              text: `${entry.file.name} is already added.`,
              actions: [
                {
                  label: "Add anyway",
                  run: () => {
                    setRepeats((current) => current.filter((other) => other !== entry));
                    addFiles([entry.file], entry.beforeId, true);
                  },
                },
                { label: "Dismiss", run: () => setRepeats((current) => current.filter((other) => other !== entry)) },
              ],
            })),
          ]}
          onMoveTo={
            previewOnly
              ? undefined
              : (id, position) => changeInPreview((current) => moveTo(current, new Set([id]), position))
          }
          // A preview of only the selected pages is a view, so a page deleted there goes from the workspace too.
          onDelete={(ids, nextId) => {
            changeInPreview((current) => deletePages(current, ids));
            setSelected((current) => new Set([...current].filter((id) => !ids.has(id))));
            setPreviewId(nextId);
          }}
          onClose={() => {
            setPreviewId(null);
            setAddedStamp(null);
          }}
          addedStamp={addedStamp}
        />
      )}

      <footer className={`mt-auto flex flex-wrap items-center gap-x-6 gap-y-2 text-sm [@media(max-height:640px)]:py-2 [@media(max-height:640px)]:lg:min-h-0 ${hasWork ? "justify-end py-3 phone:hidden" : "justify-between py-5 lg:min-h-20 phone:flex-col phone:!items-stretch phone:!gap-1 phone:!py-2"}`}>
        {!hasWork && (
          <p className="phone:hidden">
            <strong className="font-semibold">Files never leave your device.</strong> Turn off your Wi-Fi and try it.
          </p>
        )}
        {/* On a phone the row of links takes the whole width, so that the cat icon can sit at its right end */}
        <div className={`flex flex-wrap items-center gap-x-6 gap-y-2 ${hasWork ? "" : "max-[899px]:w-full"}`}>
          <details className={`pointer-coarse:hidden relative ${hasWork ? "" : "phone:hidden"}`}>
            <summary className="cursor-pointer font-medium">Keyboard shortcuts</summary>
            <FooterPopup>
              Ctrl or ⌘ + A select all · Delete remove · P preview · R rotate right · Shift + R rotate left ·
              Ctrl or ⌘ + Z undo · Ctrl or ⌘ + Shift + Z redo · Esc clear
            </FooterPopup>
          </details>
          <details className="relative">
            <summary className={`cursor-pointer font-medium pointer-coarse:min-h-11 pointer-coarse:leading-[2.75rem] ${hasWork ? "" : "phone:flex phone:min-h-10 phone:list-none phone:items-center phone:text-[13px] phone:font-normal phone:underline phone:underline-offset-2 phone:[&::-webkit-details-marker]:hidden"}`}>How to check this</summary>
            <FooterPopup>
              Your files are read and processed inside this browser tab. There is no upload, no
              account and no analytics. To check, open your browser’s developer tools, watch the
              Network tab while you export, or turn off your internet connection and keep working.
              Offline text reading is ready after you have added one image while online.
            </FooterPopup>
          </details>
          {catWorks && cats.mode !== null && (!hasWork || wide) && (
            <CatMenu
              up
              className={`max-[899px]:ml-auto ${hasWork ? "" : "phone:[&_[aria-haspopup=menu]]:size-10 phone:[&_[aria-haspopup=menu]]:rounded-[10px] phone:[&_[aria-haspopup=menu]]:border-0 phone:[&_[aria-haspopup=menu]]:bg-[color-mix(in_oklab,var(--surface)_55%,transparent)]"}`}
              mode={cats.mode}
              paused={catPaused}
              locked={cats.locked}
              onPause={() => setCatPaused((p) => !p)}
              onNap={cats.nap}
              onHibernate={cats.hibernate}
              onWake={cats.wake}
              onRemove={cats.remove}
              onShow={cats.show}
            />
          )}
        </div>
      </footer>
    </main>
    </>
  );
}
