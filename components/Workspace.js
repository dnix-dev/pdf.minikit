"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
import { IMAGE_ACCEPT, IMAGE_NAMES } from "@/lib/image-types";
import { commit, createHistory, redo, undo } from "@/lib/history";
import { DEFAULT_IMAGE_OPTIONS, gridShape, layoutFor, references, sheetFor } from "@/lib/layout";
import { loadFile, RejectedFile } from "@/lib/load-file";
import { marginKey, pdfInset } from "@/lib/margins";
import { deletePages, insertPages, groupPages, moveGroup, movePage, moveTo, pagesOf, placePage, rotatePages, select, setPerPage, shapePages, stampPage } from "@/lib/pages";
import Cat, { useReducedMotion } from "./Cat";
import CatWheel from "./CatWheel";
import ExportPanel from "./ExportPanel";
import ImageOptions from "./ImageOptions";
import MoveTo from "./MoveTo";
import PagePreview from "./PagePreview";
import PerPageSelect from "./PerPageSelect";
import { stampFromFile } from "@/lib/stamps";
import PageTile from "./PageTile";
import ShapeSelect from "./ShapeSelect";
import SheetCard from "./SheetCard";
import SheetFrame, { SHEET_PREFIX } from "./SheetFrame";
import ThemeSelect from "./ThemeSelect";
import useMarquee from "./useMarquee";

const COLOURS = ["#2563eb", "#d97706", "#059669", "#db2777", "#7c3aed", "#0891b2"];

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
  const [catPaused, setCatPaused] = useState(false);
  const catControl = useRef(null);
  // The action wheel round the cat (where the cat is, in page pixels), and the button that opened it, to give focus back to.
  const [wheel, setWheel] = useState(null);
  const wheelOpener = useRef(null);
  const wheelOn = useRef(false);
  // `pinned`: opened by a tap, a click or the cat button (it stays until you choose or tap away). Otherwise the mouse is resting on the cat.
  const openWheel = useCallback((opener, pinned = true) => {
    if (wheelOn.current) {
      // already open from a hover: a click pins it
      if (pinned) setWheel((w) => (w ? { ...w, pinned: true } : w));
      return;
    }
    const at = catControl.current?.menu?.(true);
    if (!at) return;
    wheelOpener.current = opener || null;
    wheelOn.current = true;
    setWheel({ ...at, pinned });
  }, []);
  const closeWheel = useCallback((giveFocusBack) => {
    catControl.current?.menu?.(false);
    wheelOn.current = false;
    setWheel(null);
    if (giveFocusBack === true) wheelOpener.current?.focus?.();
  }, []);
  const pickCatAction = useCallback((name) => {
    closeWheel(false);
    const cat = catControl.current;
    if (name === "run") cat?.run?.();
    else if (name === "walk") cat?.play?.("walk");
    else if (name === "sleep") cat?.play?.("bedtime");
    else if (name === "groom") cat?.play?.("lick");
  }, [closeWheel]);
  // False when the browser has no WebGL: the cat is not drawn, and its room and button go.
  const [catWorks, setCatWorks] = useState(true);
  const calm = useReducedMotion();
  const [reading, setReading] = useState("");
  const [progress, setProgress] = useState("");
  const [exportError, setExportError] = useState("");
  const [selection, setSelected] = useState(new Set());
  const anchor = useRef(null);
  const colourIndex = useRef(0);
  const insertInput = useRef(null);
  const insertBefore = useRef(null);
  const stampInput = useRef(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [phone, setPhone] = useState(false);
  const [previewId, setPreviewId] = useState(null);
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
  const sheets = groupPages(pages, isImage, imageOptions.perPage);
  const framed = (sheet) => isImage(sheet[0]) && (imageOptions.perPage > 1 || Boolean(sheet[0].perPage));

  // Shared pages whose frame is open, showing each image. The rest are one thumbnail.
  const [opened, setOpened] = useState(new Set());
  const isOpen = (sheet) => sheet.some((page) => opened.has(page.id));
  const closed = sheets.filter((sheet) => framed(sheet) && !isOpen(sheet));
  const hidden = new Set(closed.flat().map((page) => page.id));
  // Pages that were deleted or undone no longer count as selected. A closed page's images
  // are selected together, so nothing is acted on that cannot be seen.
  const picked = new Set(pages.filter((page) => selection.has(page.id)).map((page) => page.id));
  for (const sheet of closed) {
    if (sheet.some((page) => picked.has(page.id))) sheet.forEach((page) => picked.add(page.id));
  }
  const selected = new Set(pages.filter((page) => picked.has(page.id)).map((page) => page.id));

  // A whole output page can only land on another one; a single image lands on a thumbnail.
  function collisions(args) {
    const whole = String(args.active.id).startsWith(SHEET_PREFIX);
    const targets = whole
      ? new Set(sheets.map((sheet) => (framed(sheet) ? `${SHEET_PREFIX}${sheet[0].id}` : sheet[0].id)))
      : new Set([...pages.map((page) => page.id), ...closed.map((sheet) => `${SHEET_PREFIX}${sheet[0].id}`)]);
    return closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter((container) => targets.has(container.id)),
    });
  }

  // An image dropped on a closed page goes to its near end.
  function landing(fromId, toId) {
    const sheet = closed.find((found) => found[0].id === toId);
    if (!sheet) return toId;
    const before = pages.findIndex((page) => page.id === fromId) < pages.indexOf(sheet[0]);
    return (before ? sheet.at(-1) : sheet[0]).id;
  }

  function dropped({ active, over }) {
    if (!over || active.id === over.id) return;
    const bare = (id) => String(id).replace(SHEET_PREFIX, "");
    changePages((current) =>
      String(active.id).startsWith(SHEET_PREFIX)
        ? moveGroup(current, isImage, imageOptions.perPage, bare(active.id), bare(over.id))
        : movePage(current, active.id, landing(active.id, bare(over.id)), sheets),
    );
  }
  // Shared pages make the output shorter than the list of thumbnails, so both are counted.
  const counted = (count, word) => `${count} ${count === 1 ? word : `${word}s`}`;
  const pageCount =
    sheets.length === pages.length
      ? counted(pages.length, "page")
      : `${counted(sheets.length, "page")} from ${counted(pages.length, "item")}`;
  const previewIndex = pages.findIndex((page) => page.id === previewId);
  const previewPages = previewOnly ? pages.filter((page) => previewOnly.has(page.id)) : pages;
  const previewAt = previewPages.findIndex((page) => page.id === previewId);
  const marquee = useMarquee({
    enabled: !busy && pages.length > 0 && previewIndex < 0,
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
          setSheetOpen(false);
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
      setReading(`Reading ${file.name}${incoming.length > 1 ? ` (${at + 1} of ${incoming.length})` : ""}…`);
      try {
        const same = !allowRepeat && (await findDuplicate(file, addedFiles.current));
        if (same) {
          setRepeats((current) => [...current, { id: crypto.randomUUID(), file, beforeId, as: same.name }]);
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
        setRejected((current) => [...current, { id: crypto.randomUUID(), name: file.name, message }]);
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
        sheets,
      ),
    }));
  }

  function selectPage(id, keys) {
    setSelected(select(pages, selected, id, anchor.current, keys));
    if (!keys.range) anchor.current = id;
  }

  function sendTo(ids, position) {
    changePages((current) => moveTo(current, isImage, imageOptions.perPage, ids, position));
    // Shows where it went, once it is there.
    requestAnimationFrame(() =>
      document.querySelector(`[data-tile~="${[...ids][0]}"]`)?.scrollIntoView({ block: "center" }),
    );
  }

  // A closed page's thumbnail selects the way one page does, with all its images.
  function selectSheet(ids, { toggle, range }) {
    if (range && anchor.current) {
      setSelected(new Set([...select(pages, selected, ids[0], anchor.current, { toggle, range }), ...ids]));
      return;
    }
    const all = ids.every((id) => selected.has(id));
    const next = new Set(toggle || (all && selected.size === ids.length) ? selected : []);
    for (const id of ids) {
      if (all && (toggle || selected.size === ids.length)) next.delete(id);
      else next.add(id);
    }
    setSelected(next);
    anchor.current = ids[0];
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

  function changeInPreview(next) {
    setUndone(0);
    changePages(next);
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

  // Puts an image on top of the selected page, then opens the preview to position it.
  async function addImageToPage(picked) {
    const page = stampTarget;
    try {
      const pdfPage = await fileOf(page).rendered.getPage(page.index + 1);
      const added = await stampFromFile(picked, pdfPage, page.rotation);
      openPreview(page.id);
      changeInPreview((current) => stampPage(current, page.id, [...(page.stamps ?? []), added]));
    } catch {
      setRejected([{ id: crypto.randomUUID(), name: picked.name, message: "This image could not be read." }]);
    }
  }

  function removeSelected() {
    changePages((current) => deletePages(current, selected, sheets));
  }

  async function exportFiles(outputs) {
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
      download(await buildFiles(sized, files, imageOptions, setProgress));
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

  const warnings = sizeWarnings(files, phone ? "phone" : "desktop");
  const hasWork = files.length > 0 || history.past.length > 0 || history.future.length > 0;
  const tool =
    "inline-flex h-[34px] items-center whitespace-nowrap rounded-lg border border-control px-2.5 text-xs font-medium hover:bg-tint disabled:opacity-40 max-lg:h-11 max-lg:px-3.5 max-lg:text-[13px] pointer-coarse:min-h-11";
  const iconTool =
    "inline-flex size-9 items-center justify-center rounded-lg hover:bg-tint disabled:opacity-40 max-lg:h-11 max-lg:w-auto max-lg:border max-lg:border-control max-lg:px-3.5 pointer-coarse:size-11 max-lg:pointer-coarse:w-auto";
  const link =
    "rounded-lg px-1 text-xs font-semibold text-accent hover:underline disabled:opacity-40 pointer-coarse:min-h-11 pointer-coarse:px-2";
  const none = busy || selected.size === 0;

  function tile(page, first) {
    return (
      <PageTile
        key={page.id}
        page={page}
        file={fileOf(page)}
        number={pages.indexOf(page) + 1}
        letter={fileLetter(files.indexOf(fileOf(page)))}
        // The finished page it is on. Inside a frame, the frame already says so.
        pageNumber={framed([first]) ? null : sheets.findIndex((sheet) => sheet[0] === page) + 1}
        layout={{ ...layoutFor(first, imageOptions), turn: page.orientation }}
        like={likes.get(page.id)}
        place={page.place}
        selected={selected.has(page.id)}
        disabled={busy}
        onSelect={selectPage}
        onInsert={chooseInsert}
        onPreview={openPreview}
      />
    );
  }

  // A shared page's frame has as many columns as the page itself.
  const columnsOf = (page) => {
    const layout = layoutFor(page, imageOptions);
    if (layout.perPage < 2) return 1;
    return gridShape(sheetFor(1, 1, true, layout, likes.get(page.id)).page, layout.perPage)[0];
  };

  const changePerPage = (ids, perPage) => changePages((current) => setPerPage(current, isImage, ids, perPage));
  const onlyPage = selected.size === 1 ? pages.find((page) => selected.has(page.id)) : undefined;
  const stampTarget = onlyPage && !isImage(onlyPage) ? onlyPage : undefined;
  const chosenImages = pages.filter((page) => selected.has(page.id) && isImage(page));
  const counts = new Set(chosenImages.map((page) => page.perPage ?? ""));
  const chosenSheets = sheets.filter((sheet) => isImage(sheet[0]) && sheet.some((page) => selected.has(page.id))).length;
  const perPageLabel = chosenSheets === 1 ? "Images on selected page" : `Images on ${chosenSheets} selected pages`;

  // Images that share a page change shape together.
  function setShape(ids, orientation) {
    const whole = sheets.filter((sheet) => sheet.some((page) => ids.has(page.id))).flat();
    changePages((current) => shapePages(current, new Set(whole.map((page) => page.id)), orientation));
  }
  const shapes = new Set(pages.filter((page) => selected.has(page.id)).map((page) => page.orientation ?? ""));


  return (
    <main
      className="mx-auto flex min-h-screen w-full max-w-[100rem] flex-col gap-6 px-4 pb-0 lg:px-12"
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
        <div aria-hidden className="pointer-events-none absolute z-40 border border-accent bg-accent/15" style={marquee} />
      )}
      {/* Always present, so that screen readers hear each file. */}
      <div role="status" className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-4">
        {loading > 0 && (
          <p className="flex max-w-full items-center gap-2 rounded-lg border border-line bg-surface py-1 pl-2 pr-4 text-sm shadow-sheet">
            <Cat mode="wait" className="h-10 w-16 shrink-0" />
            <span className="truncate">{reading}</span>
          </p>
        )}
      </div>
      <header className="flex h-14 items-center justify-between gap-3 lg:h-[72px]">
        <h1 className="font-display text-xl font-bold lg:text-[22px]">PDF minikit</h1>
        <div className="flex items-center gap-4">
          {hasWork && <p className="text-xs text-muted lg:text-sm max-sm:hidden">Files never leave your device</p>}
          <ThemeSelect />
        </div>
      </header>

      {!hasWork && (
        // The cat sits on the top edge of the sheet, so the sheet needs room above it.
        <div className={`relative flex min-h-[28rem] flex-1 ${catWorks ? "mt-32 lg:mt-40" : "mt-4"}`}>
          {/* As wide as the sheet, so the cat can walk along its edge and never past it. */}
          <Cat mode="roam" paused={catPaused} onAvailable={setCatWorks} onTap={() => openWheel(null, true)} onHover={() => openWheel(null, false)} controlRef={catControl} className="absolute inset-x-0 bottom-full z-10" />
          {wheel && <CatWheel anchor={wheel} pinned={wheel.pinned} onPick={pickCatAction} onClose={closeWheel} />}
          <div
            className={`relative flex flex-1 flex-col justify-center gap-5 bg-surface px-9 shadow-sheet lg:gap-7 lg:px-28 ${
              dropping ? "outline-2 -outline-offset-8 outline-dashed outline-accent" : ""
            }`}
          >
            <span aria-hidden className="absolute left-2.5 top-2.5 size-6 border-b border-r border-control lg:left-6 lg:top-6 lg:size-7" />
            <span aria-hidden className="absolute right-2.5 top-2.5 size-6 border-b border-l border-control lg:right-6 lg:top-6 lg:size-7" />
            <span aria-hidden className="absolute bottom-2.5 left-2.5 size-6 border-r border-t border-control lg:bottom-6 lg:left-6 lg:size-7" />
            <span aria-hidden className="absolute bottom-2.5 right-2.5 size-6 border-l border-t border-control lg:bottom-6 lg:right-6 lg:size-7" />
            {!calm && catWorks && (
              <div className="absolute right-12 top-1 flex items-center lg:right-20 lg:top-4">
                <button
                  type="button"
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-accent hover:bg-tint disabled:opacity-40"
                  aria-label="Choose what the cat does"
                  title="Choose what the cat does"
                  aria-haspopup="menu"
                  aria-expanded={wheel !== null}
                  disabled={catPaused}
                  onClick={(e) => (wheel ? closeWheel(true) : openWheel(e.currentTarget, true))}
                >
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <ellipse cx="12" cy="16" rx="4.2" ry="3.6" />
                    <circle cx="5.5" cy="11" r="1.7" />
                    <circle cx="9.3" cy="6.8" r="1.7" />
                    <circle cx="14.7" cy="6.8" r="1.7" />
                    <circle cx="18.5" cy="11" r="1.7" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-accent hover:bg-tint disabled:opacity-40"
                  aria-label="Make the cat run"
                  title="Make the cat run"
                  disabled={catPaused}
                  onClick={() => catControl.current?.run?.()}
                >
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="15" cy="4.5" r="1.8" />
                    <path d="M13.5 8 11 14l3.5 2.5-.5 4M11 14l-2.5 4-4 .5M13.5 8l3.5 2.5 2.5-1M13.5 8 10 9.5 8 12" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="flex min-h-11 items-center rounded-lg px-3 text-xs font-semibold text-accent hover:underline"
                  aria-pressed={catPaused}
                  onClick={() => setCatPaused(!catPaused)}
                >
                  {catPaused ? "Resume cat" : "Pause cat"}
                </button>
              </div>
            )}
            {process.env.NODE_ENV !== "production" && catWorks && !calm && (
              // Testing only (development builds): jump the cat straight to a behaviour instead of waiting for it.
              <div role="group" aria-label="Cat behaviours (testing)" className="flex flex-wrap items-center gap-1 text-xs">
                <span className="mr-1 font-semibold text-muted">Cat test:</span>
                {[["jump", "jump"], ["lie", "lie"], ["sit", "sit"], ["scratch", "scratch"], ["walk", "walk"], ["edge", "edge"], ["run", "run"], ["stretch", "stretch"], ["cleaning", "lick"], ["yawn", "yawn"], ["sleep", "sleep"], ["bedtime", "bedtime"]].map(([label, name]) => (
                  <button
                    key={name}
                    type="button"
                    className="min-h-8 rounded-lg border border-control px-2.5 font-semibold capitalize text-ink hover:bg-tint"
                    onClick={() => catControl.current?.play(name)}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  className="min-h-8 rounded-lg border border-control px-2.5 font-semibold text-ink hover:bg-tint"
                  onClick={() => catControl.current?.peek(4)}
                >
                  look down
                </button>
              </div>
            )}
            <h2 className="max-w-[12ch] font-display text-5xl font-bold leading-[1.05] tracking-[-0.02em] lg:max-w-[760px] lg:text-[84px] lg:leading-none">
              Drop your pages here.
            </h2>
            <p className="text-base text-muted lg:text-lg">PDFs and photos, in any order. Sort them out, then export.</p>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-5">
              <label className="cursor-pointer">
                <input
                  type="file"
                  multiple
                  accept={`application/pdf,${IMAGE_ACCEPT}`}
                  className="peer sr-only"
                  disabled={progress !== ""}
                  onChange={(event) => {
                    addFiles(event.target.files);
                    event.target.value = "";
                  }}
                />
                <span className="flex h-[52px] items-center justify-center rounded-lg bg-ink px-8 text-[15px] font-semibold text-surface peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent lg:h-14 lg:text-base">
                  Choose files
                </span>
              </label>
              <span className="text-xs text-muted lg:text-[13px]">PDF, {IMAGE_NAMES}</span>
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
                <button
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
                <button type="button" className="underline pointer-coarse:min-h-11" onClick={dismiss}>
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
        </ul>
      )}

      <input
        ref={insertInput}
        type="file"
        multiple
        hidden
        data-testid="insert-input"
        accept={`application/pdf,${IMAGE_ACCEPT}`}
        onChange={(event) => {
          addFiles(event.target.files, insertBefore.current);
          event.target.value = "";
        }}
      />

      {warnings.length > 0 && (
        <ul role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          {warnings.map((warning, i) => (
            <li key={i}>{warning}</li>
          ))}
        </ul>
      )}

      {hasWork && (
        <>
          {/* Stays on screen, however long the document is. A single row that scrolls on phones. */}
          <div
            role="toolbar"
            aria-label="Page actions"
            className={`sticky top-0 z-20 -mx-4 flex min-h-[52px] flex-wrap items-center gap-1 border-b border-line bg-surface px-4 py-1 max-lg:flex-nowrap max-lg:overflow-x-auto max-lg:[&>*]:shrink-0 lg:-mx-12 lg:px-12 ${
              repeats.length + rejected.length + warnings.length === 0 ? "-mt-6" : ""
            }`}
          >
              <button type="button" className={iconTool} aria-label="Undo" title="Undo" disabled={busy || history.past.length === 0} onClick={() => setHistory(undo)}>
                <svg viewBox="0 0 24 24" className="size-[18px] max-lg:hidden" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6" /></svg>
                <span aria-hidden className="text-[13px] font-medium lg:hidden">Undo</span>
              </button>
              <button type="button" className={iconTool} aria-label="Redo" title="Redo" disabled={busy || history.future.length === 0} onClick={() => setHistory(redo)}>
                <svg viewBox="0 0 24 24" className="size-[18px] max-lg:hidden" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 7l5 5-5 5M20 12H10a6 6 0 0 0-6 6" /></svg>
                <span aria-hidden className="text-[13px] font-medium lg:hidden">Redo</span>
              </button>
              <button type="button" className={iconTool} aria-label="Rotate left" title="Rotate left" disabled={none} onClick={() => changePages((current) => rotatePages(current, selected, -90))}>
                <svg viewBox="0 0 24 24" className="size-[18px] max-lg:hidden" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 4v6h6M4.5 10a8 8 0 1 1 0 5" /></svg>
                <span aria-hidden className="text-[13px] font-medium lg:hidden">Rotate left</span>
              </button>
              <button type="button" className={iconTool} aria-label="Rotate right" title="Rotate right" disabled={none} onClick={() => changePages((current) => rotatePages(current, selected, 90))}>
                <svg viewBox="0 0 24 24" className="size-[18px] max-lg:hidden" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 4v6h-6M19.5 10a8 8 0 1 0 0 5" /></svg>
                <span aria-hidden className="text-[13px] font-medium lg:hidden">Rotate right</span>
              </button>
              <button type="button" className={iconTool} aria-label="Delete" title="Delete" disabled={none} onClick={removeSelected}>
                <svg viewBox="0 0 24 24" className="size-[18px] max-lg:hidden" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>
                <span aria-hidden className="text-[13px] font-medium lg:hidden">Delete</span>
              </button>
              <span aria-hidden className="mx-1.5 h-5 w-px bg-line max-lg:hidden" />
              <ShapeSelect
                value={shapes.size > 1 ? null : ([...shapes][0] ?? "")}
                disabled={none}
                onChange={(orientation) => setShape(selected, orientation)}
              />
              <button
                type="button"
                className={tool}
                disabled={busy || !stampTarget}
                title="Add an image on top of one selected PDF page"
                onClick={() => stampInput.current.click()}
              >
                Add image
              </button>
              <input
                ref={stampInput}
                type="file"
                hidden
                data-testid="toolbar-stamp-input"
                accept={IMAGE_ACCEPT}
                onChange={(event) => {
                  if (event.target.files[0]) addImageToPage(event.target.files[0]);
                  event.target.value = "";
                }}
              />
              {chosenImages.length > 0 && (
                <label className="flex h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-control pl-2.5 text-xs font-medium max-lg:h-11 pointer-coarse:min-h-11">
                  {perPageLabel}
                  <PerPageSelect
                    label={perPageLabel}
                    value={counts.size > 1 ? "" : [...counts][0]}
                    disabled={none}
                    onChange={(perPage) => changePerPage(selected, perPage)}
                    className="h-full border-0 bg-transparent"
                  />
                </label>
              )}
              <MoveTo total={sheets.length} disabled={none} className={tool} onMove={(position) => sendTo(selected, position)} />
              <div className="ml-auto flex items-center gap-2.5 whitespace-nowrap text-xs max-lg:ml-0 max-lg:pl-2">
                <span aria-live="polite" className="max-lg:hidden">
                  <strong className="font-semibold">{selected.size} selected</strong> of {pageCount}
                </span>
                <button
                  type="button"
                  className={link}
                  disabled={busy || pages.length === 0}
                  onClick={() => setSelected(new Set(pages.map((page) => page.id)))}
                >
                  Select all
                </button>
                <button type="button" className={link} disabled={none} onClick={() => setSelected(new Set())}>
                  Clear
                </button>
              </div>
            </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="space-y-4 lg:bg-surface lg:p-5 lg:shadow-sheet">
            <DndContext
              id="pages"
              sensors={sensors}
              collisionDetection={collisions}
              onDragEnd={dropped}
            >
              <SortableContext items={pages.filter((page) => !hidden.has(page.id)).map((page) => page.id)} strategy={rectSortingStrategy}>
                <ol className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] items-start gap-4">
                  {sheets.map((sheet, index) =>
                    framed(sheet) && !isOpen(sheet) ? (
                      <SheetCard
                        key={`sheet-${sheet[0].id}`}
                        sheet={sheet}
                        number={index + 1}
                        fileOf={fileOf}
                        options={imageOptions}
                        likes={likes}
                        selected={selected}
                        disabled={busy}
                        onSelect={selectSheet}
                        onInsert={chooseInsert}
                        onPreview={(ids) => {
                          openPreview(ids[0]);
                          setSelected(new Set(ids));
                        }}
                        onOpen={() => setOpened((current) => new Set([...current, ...sheet.map((page) => page.id)]))}
                      />
                    ) : framed(sheet) ? (
                      <SheetFrame
                        key={`sheet-${sheet[0].id}`}
                        id={sheet[0].id}
                        number={index + 1}
                        columns={columnsOf(sheet[0])}
                        perPage={sheet[0].perPage ?? ""}
                        onPerPage={(perPage) => changePerPage(new Set(sheet.map((page) => page.id)), perPage)}
                        disabled={busy}
                        onClose={() =>
                          setOpened((current) => new Set([...current].filter((id) => !sheet.some((page) => page.id === id))))
                        }
                      >
                        {sheet.map((page) => tile(page, sheet[0]))}
                      </SheetFrame>
                    ) : (
                      sheet.map((page) => tile(page, sheet[0]))
                    ),
                  )}
                  <li className="flex">
                    <button
                      type="button"
                      className="min-h-32 w-full rounded-lg border border-dashed border-control text-sm font-medium text-muted hover:bg-tint hover:text-ink disabled:opacity-40 pointer-coarse:min-h-44"
                      disabled={busy}
                      onClick={() => chooseInsert(null)}
                    >
                      + Add at end
                    </button>
                  </li>
                </ol>
              </SortableContext>
            </DndContext>
          </div>

          {/* On small screens the side panel is a bottom sheet. */}
          <aside
            id="panel"
            className={`divide-y divide-line overflow-y-auto overflow-x-hidden overscroll-contain border border-line bg-surface lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100dvh-5.5rem)] max-lg:fixed max-lg:inset-x-0 max-lg:bottom-16 max-lg:z-30 max-lg:max-h-[70dvh] max-lg:rounded-t-[16px] max-lg:border-x-0 max-lg:shadow-sheet ${
              sheetOpen ? "" : "max-lg:hidden"
            }`}
          >
            <section className="p-4 max-lg:pt-2">
              <div aria-hidden className="mx-auto mb-3 h-1 w-9 rounded-full bg-line lg:hidden" />
              <h2 className="mb-3 font-semibold">Files ({files.length})</h2>
              <ul className="space-y-3">
                {files.map((item, index) => (
                  <li key={item.id} aria-label={item.name} className="flex items-start gap-2 text-sm">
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
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg text-lg leading-none text-muted hover:bg-tint hover:text-ink disabled:opacity-40 pointer-coarse:size-11"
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
            </section>

            {/* Closed to begin with, so that the panel stays short. */}
            <details className="p-4">
              <summary className="cursor-pointer font-semibold pointer-coarse:min-h-11 pointer-coarse:leading-[2.75rem]">Page layout</summary>
              <div className="pt-3">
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
            </details>

            <ExportPanel pages={pages} sheets={sheets} files={files} selected={selected} busy={busy} onPreview={previewSelected} onExport={exportFiles} progress={progress} failure={exportError} />
          </aside>

          {/* Dims the pages behind the open sheet. Tapping it closes the sheet. */}
          {sheetOpen && <div aria-hidden className="fixed inset-0 z-20 bg-black/40 lg:hidden" onClick={() => setSheetOpen(false)} />}
          <div className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center gap-3 border-t border-line bg-surface px-4 lg:hidden">
            <p className="min-w-0 flex-1 truncate text-sm">
              {exportError || progress || (
                <>
                  <strong className="font-semibold">{selected.size} selected</strong> of {pageCount}
                </>
              )}
            </p>
            <button
              type="button"
              className="min-h-11 rounded-lg bg-ink px-4 text-sm font-semibold text-surface"
              aria-expanded={sheetOpen}
              aria-controls="panel"
              onClick={() => setSheetOpen(!sheetOpen)}
            >
              {sheetOpen ? "Close" : "Files and export"}
            </button>
          </div>
        </div>
        </>
      )}

      {previewIndex >= 0 && (
        <PagePreview
          pages={previewPages}
          files={files}
          layout={imageOptions}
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
          onPlace={(id, place) => changeInPreview((current) => placePage(current, id, place))}
          onStamps={(id, stamps) => changeInPreview((current) => stampPage(current, id, stamps))}
          onRotate={(id, degrees) => changeInPreview((current) => rotatePages(current, new Set([id]), degrees))}
          // A preview of selected pages is not the real order, so it cannot be changed there.
          onMove={
            previewOnly
              ? undefined
              : (fromId, toId) => changeInPreview((current) => moveGroup(current, isImage, imageOptions.perPage, fromId, toId))
          }
          onMoveTo={
            previewOnly
              ? undefined
              : (id, position) => changeInPreview((current) => moveTo(current, isImage, imageOptions.perPage, new Set([id]), position))
          }
          onClose={() => setPreviewId(null)}
        />
      )}

      <footer className={`mt-auto flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-5 text-sm lg:min-h-20 ${hasWork ? "max-lg:mb-16" : ""}`}>
        <p>
          <strong className="font-semibold">Files never leave your device.</strong> Turn off your Wi-Fi and try it.
        </p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <details className="pointer-coarse:hidden relative">
            <summary className="cursor-pointer font-medium">Keyboard shortcuts</summary>
            <p className="absolute bottom-full right-0 z-30 mb-2 w-80 max-w-[85vw] rounded-lg border border-line bg-surface p-4 text-muted shadow-sheet">
              Ctrl or ⌘ + A select all · Delete remove · P preview · R rotate right · Shift + R rotate left ·
              Ctrl or ⌘ + Z undo · Ctrl or ⌘ + Shift + Z redo · Esc clear
            </p>
          </details>
          <details className="relative">
            <summary className="cursor-pointer font-medium pointer-coarse:min-h-11 pointer-coarse:leading-[2.75rem]">How to check this</summary>
            <p className="absolute bottom-full right-0 z-30 mb-2 w-80 max-w-[85vw] rounded-lg border border-line bg-surface p-4 text-muted shadow-sheet">
              Your files are read and processed inside this browser tab. There is no upload, no
              account and no analytics. To check, open your browser’s developer tools, watch the
              Network tab while you export, or turn off your internet connection and keep working.
              Offline text reading is ready after you have added one image while online.
            </p>
          </details>
        </div>
      </footer>
    </main>
  );
}
