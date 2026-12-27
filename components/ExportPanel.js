"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ChevronDownIcon, FileInfoIcon } from "./PreviewIcons";
import { fileLetter } from "@/lib/letters";
import { NO_DETAILS } from "@/lib/metadata";
import { fillName, savedName, saveName, SNIPPETS, splitBaseName } from "@/lib/names";
import { parseRanges } from "@/lib/ranges";
import Dropdown from "./Dropdown";
import FoldSection, { useOpen } from "./FoldSection";

const button = "rounded px-3 py-2 text-sm font-medium disabled:opacity-40 pointer-coarse:min-h-11";
const primary = `${button} bg-accent text-on-accent`;
const secondary = `${button} border border-control bg-surface text-ink hover:bg-tint`;
// The chips are short, so that all four fit in one row.
const SHORT = { "File name": "Name", "Page count": "Pages" };
const field =
  "mt-1 w-full rounded border border-control bg-surface px-3 py-2 text-base text-ink placeholder:text-muted/80 lg:text-sm";

const DETAIL_HINTS = {
  title: "Optional",
  author: "Optional",
  subject: "What it is about",
  keywords: "Comma separated",
};
// One row of the PDF details: the label inside on the left, the value filling the rest. The row carries the focus ring.
const row = "flex h-[34px] items-center rounded bg-tint pl-2.5 focus-within:ring-2 focus-within:ring-accent-fg pointer-coarse:h-11";
const rowLabel = "w-[70px] shrink-0 text-xs font-semibold text-muted";
const rowValue = "h-full min-w-0 flex-1 rounded bg-transparent pr-2.5 text-base text-ink lg:text-[13px]";

/** The place in a text box nearest to the pointer, counted in characters. */
function caretAt(field, clientX) {
  const style = getComputedStyle(field);
  const context = document.createElement("canvas").getContext("2d");
  context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const start = field.getBoundingClientRect().left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
  const wanted = clientX - start + field.scrollLeft;
  const distance = (at) => Math.abs(context.measureText(field.value.slice(0, at)).width - wanted);
  let best = 0;
  for (let at = 1; at <= field.value.length; at++) if (distance(at) < distance(best)) best = at;
  return best;
}

/**
 * The side panel's lower half. `children` go at the top, in the part that scrolls, with the
 * split controls after them; the file name, its snippets and the export buttons are pinned
 * to the bottom. On small screens the panel is an ordinary part of the page, and only the
 * export buttons stay on screen.
 */
export default function ExportPanel({ pages, sheets, files, selected, busy, onPreview, onExport, progress, failure, children }) {
  const [name, setTypedName] = useState(savedName);
  const setName = (next) => {
    setTypedName(next);
    saveName(next);
  };
  const [ranges, setRanges] = useState("");
  // Written into every exported PDF. Held only while the page is open: these can be as private as the files.
  // Only the fields typed in; the rest show what the source file came with.
  const [typed, setTyped] = useState({});
  // The file picked to fill them in from.
  const [picked, setPicked] = useState(null);
  const [error, setError] = useState("");
  const input = useRef(null);
  const [detailsOpen, setDetailsOpen] = useOpen("details", false);
  const [open, setOpen] = useOpen("export", false);
  const detailsBox = useRef(null);
  const titleInput = useRef(null);
  // A snippet is being dragged, so the box shows where it can go.
  const [dragging, setDragging] = useState(false);

  const chosen = pages.filter((page) => selected.has(page.id));
  // All from one file, so that two files' details are never mixed: the one picked, or else the first,
  // in page order, that has any.
  const sources = [...new Set(pages.map((page) => page.fileId))]
    .map((id) => files.find((file) => file.id === id))
    .filter((file) => file?.details);
  const source = sources.find((file) => file.id === picked) ?? sources[0];
  const details = { ...NO_DETAILS, ...source?.details, ...typed };
  // With every page chosen, exporting the chosen pages is exporting the whole file.
  const everything = chosen.length > 0 && chosen.length === pages.length;
  const filledIn = Object.values(details).some((value) => value.trim());
  const disabled = busy || pages.length === 0;
  const first = pages.length > 0 && files.find((file) => file.id === pages[0].fileId);
  // Filled in when used, so that the time is the time of the export.
  const filled = () => fillName(name, { source: first ? first.name : "document", pages: sheets.length });

  /** Puts a snippet at `at`, or where the cursor is, in place of anything highlighted there. */
  function insert(snippet, at) {
    const field = input.current;
    // A snippet never goes behind a typed ".pdf".
    const stem = name.replace(/\.pdf$/i, "").length;
    const [start, end] = (at === undefined ? [field.selectionStart, field.selectionEnd] : [at, at]).map((place) => Math.min(place, stem));
    setName(name.slice(0, start) + snippet + name.slice(end));
    // After React has written the new value, the cursor goes behind the snippet.
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(start + snippet.length, start + snippet.length);
    });
  }

  /** The header's button: shows the details and goes to the first one, or folds them away again. */
  function toggleDetails() {
    if (open && detailsOpen) return setDetailsOpen(false);
    // On the page at once, so that there is something to scroll to and focus.
    flushSync(() => {
      setOpen(true);
      setDetailsOpen(true);
    });
    detailsBox.current.scrollIntoView({ block: "nearest" });
    titleInput.current.focus();
  }

  /** "every" makes one file per finished page; "ranges" follows the ranges typed in. */
  function split(mode) {
    let groups;
    try {
      groups =
        mode === "every" ? sheets.map((_, index) => [index]) : parseRanges(ranges, sheets.length);
    } catch (problem) {
      setError(problem.message);
      return;
    }
    setError("");
    const base = splitBaseName(pages, files, filled());
    onExport(
      groups.map((group, i) => ({
        name: `${base}-part${i + 1}.pdf`,
        // Numbers are finished pages, so images that share one stay together.
        pages: group.flatMap((position) => sheets[position]),
      })),
      details,
    );
  }

  /**
   * Accepts a dragged snippet on the box or just around it. It is inserted here rather than
   * left to the browser, and the cursor shows where it will land.
   */
  function over(event) {
    if (!dragging) return false;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    const field = input.current;
    if (event.target === field) {
      const at = caretAt(field, event.clientX);
      field.focus();
      field.setSelectionRange(at, at);
    }
    return true;
  }

  function drop(event) {
    if (!over(event)) return;
    setDragging(false);
    const field = input.current;
    insert(event.dataTransfer.getData("text/plain"), event.target === field ? caretAt(field, event.clientX) : undefined);
  }

  return (
    <>
      {/* The Export section draws no line of its own: the footer's is right under it. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden overscroll-contain bg-surface max-[899px]:overflow-visible [&>details:last-child]:border-b-0">
        {children}
        <FoldSection name="split" title="Split into a ZIP">
          <div className="space-y-2 px-4 pb-4">
            <h3 className="text-sm font-medium">By page range</h3>
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                split("ranges");
              }}
            >
              <input
                aria-label="Page ranges, one file each"
                className={`${field} !mt-0 min-w-0 flex-1`}
                placeholder="1-3, 4-7"
                value={ranges}
                onChange={(event) => {
                  setRanges(event.target.value);
                  setError("");
                }}
              />
              <button title="Split the file into a ZIP, one PDF for each range typed above" type="submit" className={secondary} disabled={disabled}>
                Split
              </button>
            </form>
            {error && (
              <p role="alert" className="text-sm text-red-700 dark:text-red-400">
                {error}
              </p>
            )}
            <button title="Put every page in its own PDF, in a ZIP"
              type="button"
              className="rounded text-xs font-semibold text-accent-fg underline underline-offset-2 disabled:opacity-40 pointer-coarse:min-h-11"
              disabled={disabled}
              onClick={() => split("every")}
            >
              Split every page
            </button>
          </div>
        </FoldSection>
        {/* On the Export heading's row, but beside the section rather than in its summary, so that pressing it does not fold Export. */}
        <div className="relative z-20 h-0 shrink-0">
          <button
            type="button"
            className="absolute right-4 top-3 flex size-8 items-center justify-center rounded-[6px] bg-tint text-muted hover:bg-well hover:text-ink pointer-coarse:top-[22px]"
            title="PDF details"
            aria-label={filledIn ? "PDF details, filled in" : "PDF details"}
            aria-expanded={open && detailsOpen}
            onClick={toggleDetails}
          >
            <FileInfoIcon size={16} />
            {filledIn && <span aria-hidden className="absolute right-1 top-1 size-[7px] rounded-full bg-accent" />}
          </button>
        </div>
        <FoldSection name="export" title="Export" state={[open, setOpen]}>
          <div className="space-y-3 px-4 pb-4">
            {/* The outer box keeps the spacing, so that the inner one can reach past it. */}
            <div>
              <div
                // Padding makes the target bigger without moving anything.
                className="-m-2 p-2 text-sm"
                onDragEnter={over}
                onDragOver={over}
                onDrop={drop}
              >
                <label htmlFor="export-name" className="mb-1 block text-xs text-muted">
                  File name
                </label>
                <div className="relative">
                  <input
                    id="export-name"
                    ref={input}
                    className={`${field} !mt-0 h-11 pr-11 ${dragging ? "border-dashed border-accent-fg ring-2 ring-accent-fg/40" : ""}`}
                    value={name}
                    placeholder="merged"
                    spellCheck={false}
                    title="The pattern is remembered on this device."
                    onChange={(event) => setName(event.target.value)}
                  />
                  {name && (
                    <button
                      type="button"
                      // Out of the way of a drop on the right end of the box.
                      className={`${dragging ? "invisible" : ""} absolute inset-y-0 right-0 flex w-11 items-center justify-center text-lg text-muted hover:text-ink`}
                      aria-label="Clear file name"
                      title="Clear"
                      onClick={() => {
                        setName("");
                        input.current.focus();
                      }}
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-1" role="group" aria-label="Add to the file name">
              {Object.entries(SNIPPETS).map(([snippet, label]) => (
                <button
                  key={snippet}
                  type="button"
                  className="cursor-grab whitespace-nowrap rounded-full bg-tint px-2.5 py-0.5 text-xs font-medium hover:bg-well pointer-coarse:min-h-11"
                  title={`Click or drag to add ${snippet}`}
                  aria-label={`Add ${label.toLowerCase()} to the file name`}
                  // Dropping it on the text box puts it where the pointer is.
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData("text/plain", snippet);
                    event.dataTransfer.effectAllowed = "copy";
                    setDragging(true);
                  }}
                  onDragEnd={() => setDragging(false)}
                  onClick={() => insert(snippet)}
                >
                  + {SHORT[label] ?? label}
                </button>
              ))}
            </div>
            {/* The margins keep it clear of the sticky heading above, and on phones of the footer below. */}
            <details ref={detailsBox} open={detailsOpen} className="group scroll-mt-14 border-t border-line pt-3 max-[899px]:scroll-mb-40">
              <summary
                className="flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden pointer-coarse:min-h-11"
                onClick={(event) => {
                  event.preventDefault();
                  setDetailsOpen(!detailsOpen);
                }}
              >
                <span className="text-[13px] font-semibold">PDF details</span>
                <span className="text-xs text-muted group-open:hidden">Optional</span>
                <span aria-hidden className="ml-auto flex transition-transform group-open:rotate-180">
                  <ChevronDownIcon size={16} />
                </span>
              </summary>
              <div className="space-y-1.5 pt-2.5">
                {sources.length > 1 && (
                  <label className={row}>
                    <span className={rowLabel}>Fill in from</span>
                    <Dropdown
                      className={`${rowValue} focus-visible:!outline-none`}
                      value={source.id}
                      options={sources.map((file) => ({ value: file.id, label: `${fileLetter(files.indexOf(file))} · ${file.name}` }))}
                      onChange={(id) => {
                        setPicked(id);
                        // Picking a file fills every field from it, over anything typed.
                        setTyped({});
                      }}
                    />
                  </label>
                )}
                {Object.keys(NO_DETAILS).map((key) => (
                  <label key={key} className={row}>
                    <span className={`${rowLabel} capitalize`}>{key}</span>
                    <input
                      ref={key === "title" ? titleInput : undefined}
                      className={`${rowValue} placeholder:text-muted/90`}
                      value={details[key]}
                      placeholder={DETAIL_HINTS[key]}
                      autoComplete="off"
                      onChange={(event) => setTyped({ ...typed, [key]: event.target.value })}
                    />
                  </label>
                ))}
              </div>
            </details>
          </div>
        </FoldSection>
      </div>

      <div className="shrink-0 space-y-3 border-t border-line bg-surface px-4 pb-4 pt-3 max-[899px]:sticky max-[899px]:bottom-0 max-[899px]:z-10">
        {first && !disabled && (
          <p className="truncate text-center text-sm text-muted" title={filled()}>
            Saves as <span className="font-semibold text-ink">{filled()}</span>
          </p>
        )}
        <p role="status" className="text-sm text-muted empty:hidden">
          {progress}
        </p>
        {failure && (
          <p role="alert" className="rounded border border-red-300 bg-red-50 p-2 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
            {failure}
          </p>
        )}
        <button title="Merge all the pages into one PDF and save it"
          type="button"
          className={`${primary} h-10 w-full`}
          disabled={disabled}
          onClick={() => onExport([{ name: filled(), pages }], details)}
        >
          Export as one PDF
        </button>
        {chosen.length > 0 && (
          <>
            {!everything && (
              <button title="Save only the selected pages as a PDF"
                type="button"
                className={`${secondary} h-11 w-full`}
                disabled={busy}
                onClick={() =>
                  onExport([{ name: `${splitBaseName(chosen, files, filled())}-selected.pdf`, pages: chosen }], details)
                }
              >
                Export selected ({chosen.length})
              </button>
            )}
            <button title={everything ? "Look through all the pages in a large view" : "Look through the selected pages in a large view"} type="button" className="w-full rounded px-2 py-1 text-sm font-semibold text-accent-fg underline underline-offset-2 disabled:opacity-40 pointer-coarse:min-h-11" disabled={busy} onClick={onPreview}>
              {everything ? "Preview all" : "Preview selected"} ({chosen.length})
            </button>
          </>
        )}
      </div>
    </>
  );
}
