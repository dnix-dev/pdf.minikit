"use client";

import { useEffect, useRef, useState } from "react";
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
import { findDuplicate } from "@/lib/duplicates";
import { IMAGE_ACCEPT, IMAGE_NAMES } from "@/lib/image-types";
import { commit, createHistory, redo, undo } from "@/lib/history";
import { DEFAULT_IMAGE_OPTIONS, gridShape, layoutFor, references, sheetFor } from "@/lib/layout";
import { loadFile, RejectedFile } from "@/lib/load-file";
import { marginKey, pdfInset } from "@/lib/margins";
import { deletePages, insertPages, groupPages, moveGroup, movePage, moveTo, pagesOf, placePage, rotatePages, select, setPerPage, shapePages, stampPage } from "@/lib/pages";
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
    "rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm hover:border-stone-500 disabled:opacity-40 pointer-coarse:min-h-11 dark:border-stone-700 dark:bg-stone-900";
  const none = busy || selected.size === 0;

  function tile(page, first) {
    return (
      <PageTile
        key={page.id}
        page={page}
        file={fileOf(page)}
        number={pages.indexOf(page) + 1}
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
      className="mx-auto flex min-h-screen max-w-7xl flex-col gap-6 p-6"
      // Only files are caught here, so that text can still be dropped into a text box.
      onDragOver={(event) => event.dataTransfer.types.includes("Files") && event.preventDefault()}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        if (!progress) addFiles(event.dataTransfer.files);
      }}
    >
      {marquee && (
        <div aria-hidden className="pointer-events-none absolute z-40 border border-sky-600 bg-sky-500/15" style={marquee} />
      )}
      {/* Always present, so that screen readers hear each file. */}
      <div role="status" className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-4">
        {loading > 0 && (
          <p className="truncate rounded-lg bg-stone-900 px-4 py-2 text-sm text-white shadow-lg dark:bg-stone-100 dark:text-stone-900">
            {reading}
          </p>
        )}
      </div>
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold">PDF minikit</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="text-sm text-stone-600 dark:text-stone-400">Files never leave your device</p>
          <ThemeSelect />
        </div>
      </header>

      <label className="cursor-pointer rounded-lg border-2 border-dashed border-stone-300 bg-white dark:border-stone-700 dark:bg-stone-900 p-8 text-center focus-within:border-stone-900 hover:border-stone-500 dark:focus-within:border-stone-100">
        <span className="font-medium">Drop PDFs and images here, or choose files</span>
        <span className="mt-1 block text-sm text-stone-600 dark:text-stone-400">PDF, {IMAGE_NAMES}</span>
        <input
          type="file"
          multiple
          accept={`application/pdf,${IMAGE_ACCEPT}`}
          className="sr-only"
          disabled={progress !== ""}
          onChange={(event) => {
            addFiles(event.target.files);
            event.target.value = "";
          }}
        />
      </label>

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
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="space-y-4">
            {/* Stays on screen, however long the document is. A single row that scrolls on phones. */}
            <div
              role="toolbar"
              aria-label="Page actions"
              className="sticky top-0 z-20 -mx-4 -my-2 flex px-4 flex-wrap items-center gap-2 bg-stone-50 py-2 max-lg:flex-nowrap max-lg:overflow-x-auto max-lg:[&>*]:shrink-0 dark:bg-stone-950"
            >
              <button type="button" className={tool} disabled={busy || history.past.length === 0} onClick={() => setHistory(undo)}>
                Undo
              </button>
              <button type="button" className={tool} disabled={busy || history.future.length === 0} onClick={() => setHistory(redo)}>
                Redo
              </button>
              <button type="button" className={tool} disabled={none} onClick={() => changePages((current) => rotatePages(current, selected, -90))}>
                Rotate left
              </button>
              <button type="button" className={tool} disabled={none} onClick={() => changePages((current) => rotatePages(current, selected, 90))}>
                Rotate right
              </button>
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
                <label className="flex items-center gap-2 text-sm">
                  {perPageLabel}
                  <PerPageSelect
                    label={perPageLabel}
                    value={counts.size > 1 ? "" : [...counts][0]}
                    disabled={none}
                    onChange={(perPage) => changePerPage(selected, perPage)}
                  />
                </label>
              )}
              <MoveTo total={sheets.length} disabled={none} className={tool} onMove={(position) => sendTo(selected, position)} />
              <button type="button" className={tool} disabled={none} onClick={removeSelected}>
                Delete
              </button>
              <button
                type="button"
                className={tool}
                disabled={busy || pages.length === 0}
                onClick={() => setSelected(new Set(pages.map((page) => page.id)))}
              >
                Select all
              </button>
              <button type="button" className={tool} disabled={none} onClick={() => setSelected(new Set())}>
                Clear
              </button>
              <p className="ml-auto text-sm text-stone-600 max-lg:order-first max-lg:ml-0 dark:text-stone-400">
                {pageCount}, {selected.size} selected
              </p>
            </div>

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
                      className="min-h-32 w-full rounded border-2 border-dashed border-stone-300 dark:border-stone-700 text-sm hover:border-stone-500 disabled:opacity-40"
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
            className={`space-y-6 overflow-y-auto overflow-x-hidden overscroll-contain lg:max-h-[calc(100dvh-3rem)] lg:px-2 max-lg:pb-0 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-16 max-lg:z-30 max-lg:max-h-[70dvh] max-lg:rounded-t-2xl max-lg:border-t max-lg:border-stone-300 max-lg:bg-stone-50 max-lg:p-4 max-lg:shadow-2xl lg:sticky lg:top-6 dark:max-lg:border-stone-700 dark:max-lg:bg-stone-900 ${
              sheetOpen ? "" : "max-lg:hidden"
            }`}
          >
            <section>
              <h2 className="mb-2 font-medium">Files</h2>
              <ul className="space-y-2">
                {files.map((item) => (
                  <li key={item.id} aria-label={item.name} className="flex items-center gap-2 text-sm">
                    <span className="size-3 shrink-0 rounded-full" style={{ background: item.colour }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{item.name}</span>
                      <span className="text-stone-600 dark:text-stone-400">
                        {item.pageCount} {item.pageCount === 1 ? "page" : "pages"} · {formatSize(item.size)}
                      </span>
                    </span>
                    <button type="button" className="underline disabled:opacity-40 pointer-coarse:min-h-11 pointer-coarse:px-2" disabled={busy} onClick={() => removeFile(item)}>
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            {/* Closed to begin with, so that the panel stays short. */}
            <details>
              <summary className="cursor-pointer font-medium pointer-coarse:min-h-11">Page layout</summary>
              <div className="pt-2">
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

          <div className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center gap-3 border-t border-stone-300 bg-stone-50 px-4 lg:hidden dark:border-stone-700 dark:bg-stone-950">
            <p className="min-w-0 flex-1 truncate text-sm">
              {exportError || progress || pageCount}
            </p>
            <button
              type="button"
              className="min-h-11 rounded-lg bg-stone-900 px-4 text-sm font-medium text-white dark:bg-stone-100 dark:text-stone-900"
              aria-expanded={sheetOpen}
              aria-controls="panel"
              onClick={() => setSheetOpen(!sheetOpen)}
            >
              {sheetOpen ? "Close" : "Files and export"}
            </button>
          </div>
        </div>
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

      <footer className={`mt-auto space-y-2 border-t border-stone-200 pt-4 text-sm text-stone-600 dark:border-stone-800 dark:text-stone-400 ${hasWork ? "max-lg:mb-16" : ""}`}>
        <details>
          <summary className="cursor-pointer">How your files stay private</summary>
          <p className="mt-2 max-w-prose">
            Your files are read and processed inside this browser tab. There is no upload, no
            account and no analytics. To check, open your browser’s developer tools, watch the
            Network tab while you export, or turn off your internet connection and keep working.
            Offline text reading is ready after you have added one image while online.
          </p>
        </details>
        <details className="pointer-coarse:hidden">
          <summary className="cursor-pointer">Keyboard shortcuts</summary>
          <p className="mt-2">
            Ctrl or ⌘ + A select all · Delete remove · P preview · R rotate right · Shift + R rotate left ·
            Ctrl or ⌘ + Z undo · Ctrl or ⌘ + Shift + Z redo · Esc clear
          </p>
        </details>
      </footer>
    </main>
  );
}
