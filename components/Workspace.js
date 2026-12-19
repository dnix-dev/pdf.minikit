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
import { commit, createHistory, redo, undo } from "@/lib/history";
import { DEFAULT_IMAGE_OPTIONS, references } from "@/lib/layout";
import { loadFile, RejectedFile } from "@/lib/load-file";
import { marginKey, pdfInset } from "@/lib/margins";
import { deletePages, insertPages, movePage, pagesOf, placePage, rotatePages, select } from "@/lib/pages";
import ExportPanel from "./ExportPanel";
import ImageOptions from "./ImageOptions";
import PagePreview from "./PagePreview";
import PageTile from "./PageTile";
import ThemeSelect from "./ThemeSelect";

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
  const [imageOptions, setImageOptions] = useState(DEFAULT_IMAGE_OPTIONS);
  const [rejected, setRejected] = useState([]);
  const [loading, setLoading] = useState(0);
  const [progress, setProgress] = useState("");
  const [exportError, setExportError] = useState("");
  const [selection, setSelected] = useState(new Set());
  const anchor = useRef(null);
  const colourIndex = useRef(0);
  const insertInput = useRef(null);
  const insertBefore = useRef(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [phone, setPhone] = useState(false);
  const [previewId, setPreviewId] = useState(null);
  // The pages the preview is limited to, or null when it covers all of them.
  const [previewOnly, setPreviewOnly] = useState(null);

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

  // Pages that were deleted or undone no longer count as selected.
  const selected = new Set(pages.filter((page) => selection.has(page.id)).map((page) => page.id));
  const change = (next) => setHistory((current) => commit(current, next));
  const changePages = (next) =>
    change((state) => {
      const changed = next(state.pages);
      return changed === state.pages ? state : { ...state, pages: changed };
    });
  const busy = loading > 0 || progress !== "";
  // Taken from the whole workspace, so a split or selected export matches the preview.
  const following = references(pages, files);
  const fileOf = (page) => files.find((file) => file.id === page.fileId);
  // The PDF pages whose white border image pages copy. Measuring one means rendering it.
  const sources =
    imageOptions.pages === "match" ? [...following.values()].flatMap((like) => like.from ?? []) : [];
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
  const likes = new Map(
    [...following].map(([id, { page, from }]) => [id, { page, inset: from && insets[marginKey(from)] }]),
  );
  const previewIndex = pages.findIndex((page) => page.id === previewId);
  const previewPages = previewOnly ? pages.filter((page) => previewOnly.has(page.id)) : pages;
  const previewAt = previewPages.findIndex((page) => page.id === previewId);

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

  async function addFiles(list, beforeId) {
    const incoming = Array.from(list);
    setRejected([]);
    setExportError("");
    setLoading((count) => count + 1);
    // One at a time, so the order is kept and memory use stays low.
    for (const file of incoming) {
      try {
        const item = await loadFile(file);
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
      pages: state.pages.filter((page) => page.fileId !== item.id),
    }));
  }

  function selectPage(id, keys) {
    setSelected(select(pages, selected, id, anchor.current, keys));
    if (!keys.range) anchor.current = id;
  }

  function openPreview(id) {
    // The previewed page stays selected, even if the first click had just cleared it.
    setSelected(new Set([id]));
    setPreviewOnly(null);
    setPreviewId(id);
  }

  function previewSelected() {
    setPreviewOnly(selected);
    setPreviewId(pages.find((page) => selected.has(page.id)).id);
  }

  // Browsing the selected pages must not change the selection.
  function stepPreview(id) {
    if (previewOnly) setPreviewId(id);
    else openPreview(id);
  }

  function removeSelected() {
    changePages((current) => deletePages(current, selected));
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
              const copies = imageOptions.pages === "match" && like.from;
              const inset = copies ? await pdfInset(fileOf(like.from), like.from) : undefined;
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

  return (
    <main
      className="mx-auto flex min-h-screen max-w-7xl flex-col gap-6 p-6"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        if (!progress) addFiles(event.dataTransfer.files);
      }}
    >
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold">PDF minikit</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="text-sm text-stone-600 dark:text-stone-400">Files never leave your device</p>
          <ThemeSelect />
        </div>
      </header>

      <label className="cursor-pointer rounded-lg border-2 border-dashed border-stone-300 bg-white dark:border-stone-700 dark:bg-stone-900 p-8 text-center focus-within:border-stone-900 hover:border-stone-500 dark:focus-within:border-stone-100">
        <span className="font-medium">Drop PDFs and images here, or choose files</span>
        <span className="mt-1 block text-sm text-stone-600 dark:text-stone-400">PDF, JPG, PNG and WebP</span>
        <input
          type="file"
          multiple
          accept="application/pdf,image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={progress !== ""}
          onChange={(event) => {
            addFiles(event.target.files);
            event.target.value = "";
          }}
        />
      </label>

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
        accept="application/pdf,image/jpeg,image/png,image/webp"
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
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="space-y-4">
            <div role="toolbar" aria-label="Page actions" className="flex flex-wrap items-center gap-2">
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
              <p className="ml-auto text-sm text-stone-600 dark:text-stone-400">
                {pages.length} {pages.length === 1 ? "page" : "pages"}, {selected.size} selected
              </p>
            </div>

            <DndContext
              id="pages"
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={({ active, over }) => over && changePages((current) => movePage(current, active.id, over.id))}
            >
              <SortableContext items={pages.map((page) => page.id)} strategy={rectSortingStrategy}>
                <ol className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-4">
                  {pages.map((page, i) => (
                    <PageTile
                      key={page.id}
                      page={page}
                      file={files.find((item) => item.id === page.fileId)}
                      number={i + 1}
                      layout={imageOptions}
                      like={likes.get(page.id)}
                      place={page.place}
                      selected={selected.has(page.id)}
                      disabled={busy}
                      onSelect={selectPage}
                      onInsert={chooseInsert}
                      onPreview={openPreview}
                    />
                  ))}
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
            className={`space-y-6 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-16 max-lg:z-30 max-lg:max-h-[70dvh] max-lg:overflow-y-auto max-lg:rounded-t-2xl max-lg:border-t max-lg:border-stone-300 max-lg:bg-stone-50 max-lg:p-4 max-lg:shadow-2xl lg:sticky lg:top-6 dark:max-lg:border-stone-700 dark:max-lg:bg-stone-900 ${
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

            <ImageOptions
              options={imageOptions}
              hasImages={pages.some((page) => files.find((item) => item.id === page.fileId).kind === "image")}
              hasPdf={pages.some((page) => files.find((item) => item.id === page.fileId).kind === "pdf")}
              disabled={busy}
              onChange={setImageOptions}
            />

            <ExportPanel pages={pages} files={files} selected={selected} busy={busy} onPreview={previewSelected} onExport={exportFiles} />

            <p role="status" className="text-sm text-stone-600 dark:text-stone-400">
              {progress}
            </p>
            {exportError && (
              <p role="alert" className="text-sm text-red-700 dark:text-red-400">
                {exportError}
              </p>
            )}
          </aside>

          <div className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center gap-3 border-t border-stone-300 bg-stone-50 px-4 lg:hidden dark:border-stone-700 dark:bg-stone-950">
            <p className="min-w-0 flex-1 truncate text-sm">
              {exportError || progress || `${pages.length} ${pages.length === 1 ? "page" : "pages"}`}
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
          onPlace={(id, place) => changePages((current) => placePage(current, id, place))}
          onRotate={(id, degrees) => changePages((current) => rotatePages(current, new Set([id]), degrees))}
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
            Ctrl or ⌘ + A select all · Delete remove · R rotate right · Shift + R rotate left ·
            Ctrl or ⌘ + Z undo · Ctrl or ⌘ + Shift + Z redo · Esc clear
          </p>
        </details>
      </footer>
    </main>
  );
}
