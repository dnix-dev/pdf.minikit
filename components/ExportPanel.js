"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ChevronDownIcon, EyeIcon, FileIcon, FileInfoIcon } from "./PreviewIcons";
import { fileLetter } from "@/lib/letters";
import { NO_DETAILS } from "@/lib/metadata";
import { fillName, savedName, saveName, SNIPPETS, splitBaseName } from "@/lib/names";
import { parseRanges } from "@/lib/ranges";
import BottomSheet from "./BottomSheet";
import Dropdown from "./Dropdown";
import FoldSection, { useOpen } from "./FoldSection";
import PageTextFields, { PageTextHeading } from "./PageTextFields";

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
const rowLabel = "w-[70px] shrink-0 text-[11px] font-semibold text-muted";
const rowValue = "h-full min-w-0 flex-1 rounded bg-transparent pr-2.5 text-[13px] text-ink lg:text-xs";

/** Opens and shuts its content by height, when asked to move at all. Shut, it takes no focus and is not read out. */
function Fold({ shown, children }) {
  return (
    <div inert={!shown} className={`grid transition-[grid-template-rows,visibility] duration-150 motion-reduce:transition-none ${shown ? "grid-rows-[1fr]" : "invisible grid-rows-[0fr]"}`}>
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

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
export default function ExportPanel({ pages, sheets, files, selected, busy, onPreview, onExport, progress, failure, phone = false, actions, pageTextValue, onPageText, children }) {
  const [name, setTypedName] = useState(savedName);
  const setName = (next) => {
    setTypedName(next);
    saveName(next);
  };
  const [ranges, setRanges] = useState("");
  // Written into every exported PDF. Held only while the page is open: these can be as private as the files.
  // Which file's details are used: null for the first that has any, "none", or `{ id, at }`, where
  // `at` is its place in the Files list, so that the next one can stand in if it is removed.
  const [picked, setPicked] = useState(null);
  // All four values as soon as one is edited, so that nothing done to the files can change them.
  const [custom, setCustom] = useState(null);
  const [error, setError] = useState("");
  const input = useRef(null);
  const [detailsOpen, setDetailsOpen] = useOpen("details", false);
  const [textOpen, setTextOpen] = useOpen("page-text", false);
  // Folded, the foot of the side panel is just its export buttons, which leaves more room above.
  const [footOpen, setFootOpen] = useOpen("export-footer", true);
  // The first page's size in points, for the small page in the numbers and watermark section. An image's is taken as A4.
  const lead = sheets[0]?.[0];
  const own = lead && files.find((file) => file.id === lead.fileId)?.sizes?.[lead.index];
  const sample = !own ? [595, 842] : lead.rotation % 180 ? [own[1], own[0]] : own;
  const textFields = () => <PageTextFields value={pageTextValue} onChange={onPageText} sample={sample} total={Math.max(1, sheets.length)} />;
  const textHeading = () => <PageTextHeading value={pageTextValue} total={Math.max(1, sheets.length)} open={textOpen} />;
  const [open, setOpen] = useOpen("export", false);
  const detailsBox = useRef(null);
  const titleInput = useRef(null);
  // On a phone: the button that opened the export sheet, or null while it is shut.
  const [sheetFrom, setSheetFrom] = useState(null);
  // A snippet is being dragged, so the box shows where it can go.
  const [dragging, setDragging] = useState(false);

  const chosen = pages.filter((page) => selected.has(page.id));
  // All four come from one file, so that two files' values are never mixed.
  const sources = files.filter((file) => file.details);
  let source = sources[0];
  if (picked === "none") source = undefined;
  else if (picked) {
    const chosenFile = sources.find((file) => file.id === picked.id);
    source = chosenFile ?? sources.find((file) => files.indexOf(file) >= picked.at) ?? sources[0];
    const at = files.indexOf(source);
    // Adjusted while rendering, as React suggests for state that follows the props.
    if (source?.id !== picked.id || at !== picked.at) setPicked(source ? { id: source.id, at } : null);
  }
  const details = custom ?? { ...NO_DETAILS, ...source?.details };
  const edit = (key, value) => setCustom({ ...details, [key]: value });
  const fileName = (file) => `${fileLetter(files.indexOf(file))} · ${file.name}`;
  // The picker, in full inside the details and as a chip on the Export heading: one choice and one list.
  const sourceValue = custom ? "custom" : (source?.id ?? "none");
  const sourceOptions = [
    ...sources.map((file) => {
      const { title, author, subject, keywords } = file.details;
      return { value: file.id, label: fileName(file), dot: file.colour, hint: [title, author].filter(Boolean).join(" · ") || subject || keywords };
    }),
    { value: "none", label: "None", hint: "Empty fields" },
  ];
  const chooseSource = (id) => {
    setPicked(id === "none" ? id : { id, at: files.findIndex((file) => file.id === id) });
    setCustom(null);
  };
  const detailsShown = open && detailsOpen;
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

  const exportAll = () => onExport([{ name: filled(), pages }], details);
  const exportChosen = () => onExport([{ name: `${splitBaseName(chosen, files, filled())}-selected.pdf`, pages: chosen }], details);
  const status = (
    <>
      <p role="status" className="text-sm text-muted empty:hidden">
        {progress}
      </p>
      {failure && (
        <p role="alert" className="rounded border border-red-300 bg-red-50 p-2 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          {failure}
        </p>
      )}
    </>
  );

  if (phone) {
    const phoneRow = "flex h-11 items-center rounded-[10px] bg-tint pl-3 focus-within:ring-2 focus-within:ring-accent-fg";
    const phoneLabel = "w-[72px] shrink-0 text-xs text-muted";
    // 16px: below that, an iPhone zooms the page in when the box is tapped.
    const phoneValue = "h-full min-w-0 flex-1 rounded-[10px] bg-transparent pr-3 text-base text-ink placeholder:text-muted/90";
    const detailRow = (key) => (
      <label key={key} className={phoneRow}>
        <span className={`${phoneLabel} capitalize`}>{key}</span>
        <input
          className={phoneValue}
          value={details[key]}
          placeholder={key === "title" ? "Add a PDF title" : DETAIL_HINTS[key]}
          autoComplete="off"
          onChange={(event) => edit(key, event.target.value)}
        />
      </label>
    );
    const big = "flex h-12 short:h-10 items-center justify-center rounded-[10px] text-sm font-semibold disabled:opacity-40";
    const solid = `${big} bg-accent text-on-accent`;
    const outline = `${big} border border-control bg-surface text-ink`;
    return (
      <>
        <div className="shrink-0 space-y-2 border-t border-line bg-surface px-4 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] short:space-y-1.5 short:pt-1.5 short:pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
          {status}
          {chosen.length > 0 ? (
            <>
              {actions}
              <div className="flex gap-2">
                <button type="button" className={`${outline} flex-[2]`} disabled={disabled} onClick={exportAll}>
                  Export all
                </button>
                <button type="button" className={`${solid} flex-[3]`} disabled={busy} onClick={exportChosen}>
                  Export selected ({chosen.length})
                </button>
              </div>
            </>
          ) : (
            <div className="flex gap-2.5">
              <button
                type="button"
                className="relative flex size-12 shrink-0 items-center justify-center rounded-[10px] bg-tint text-ink short:size-10"
                aria-label={filledIn ? "PDF details, filled in" : "PDF details"}
                aria-haspopup="dialog"
                onClick={(event) => setSheetFrom(event.currentTarget)}
              >
                <FileInfoIcon size={20} />
                {filledIn && <span aria-hidden className="absolute right-2 top-2 size-[7px] rounded-full bg-accent" />}
              </button>
              <button type="button" className={`${solid} flex-1`} disabled={disabled} onClick={exportAll}>
                Export as one PDF
              </button>
            </div>
          )}
        </div>
        {sheetFrom && (
          <BottomSheet
            title="Export"
            opener={sheetFrom}
            onClose={() => setSheetFrom(null)}
            footer={
              <>
                {status}
                {first && !disabled && (
                  <p className="truncate text-center text-sm text-muted" title={filled()}>
                    Saves as <span className="font-semibold text-ink">{filled()}</span>
                  </p>
                )}
                <button type="button" className={`${solid} w-full`} disabled={disabled} onClick={exportAll}>
                  Export as one PDF
                </button>
              </>
            }
          >
            <div className="space-y-2">
              {!detailsOpen && detailRow("title")}
              <div className={phoneRow}>
                <label htmlFor="export-name" className={phoneLabel}>
                  Name
                </label>
                <input
                  id="export-name"
                  ref={input}
                  className={phoneValue}
                  value={name}
                  placeholder="merged"
                  spellCheck={false}
                  onChange={(event) => setName(event.target.value)}
                />
                {name && (
                  <button type="button" className="flex size-11 shrink-0 items-center justify-center text-lg text-muted" aria-label="Clear file name" onClick={() => setName("")}>
                    ×
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Add to the file name">
                {Object.entries(SNIPPETS).map(([snippet, label]) => (
                  <button key={snippet} type="button" className="h-10 rounded-full bg-tint px-3 text-xs font-medium" aria-label={`Add ${label.toLowerCase()} to the file name`} onClick={() => insert(snippet)}>
                    + {SHORT[label] ?? label}
                  </button>
                ))}
              </div>
              <button type="button" className="flex h-11 w-full items-center justify-between text-sm font-semibold" aria-expanded={detailsOpen} onClick={() => setDetailsOpen(!detailsOpen)}>
                PDF details
                <span aria-hidden className={`flex transition-transform ${detailsOpen ? "rotate-180" : ""}`}>
                  <ChevronDownIcon size={16} />
                </span>
              </button>
              {detailsOpen && Object.keys(NO_DETAILS).map(detailRow)}
              {sources.length > 1 && (
                <label className="block">
                  <span className="mb-1 block text-xs text-muted">Use details from</span>
                  <Dropdown
                    className="h-11 w-full rounded-[10px] border border-control bg-surface px-3 text-sm font-medium"
                    title=""
                    value={sourceValue}
                    placeholder="Custom"
                    options={sourceOptions}
                    onChange={chooseSource}
                  />
                </label>
              )}
              {custom && (source || (picked === "none" && sources.length > 1)) && (
                <button type="button" className="block min-h-10 max-w-full truncate text-xs font-semibold text-accent-fg underline underline-offset-2" onClick={() => setCustom(null)}>
                  Reset to {source ? fileName(source) : "None"}
                </button>
              )}
              <button type="button" className="flex min-h-11 w-full items-center justify-between gap-2 text-left" aria-expanded={textOpen} onClick={() => setTextOpen(!textOpen)}>
                {textHeading()}
              </button>
              {textOpen && textFields()}
            </div>
          </BottomSheet>
        )}
      </>
    );
  }

  return (
    <>
      {/* The Export section draws no line of its own: the footer's is right under it. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain bg-surface max-[899px]:overflow-visible [&>details:last-child]:border-b-0">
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
          {sources.length > 1 && !detailsShown && (
            <div className="absolute right-14 top-3 pointer-coarse:top-[22px]">
              <Dropdown
                className="h-8 !justify-start !gap-1.5 rounded-[6px] bg-tint px-2.5 text-xs font-medium text-ink hover:bg-well"
                ariaLabel={`Use details from: ${custom ? "Custom" : (source?.name ?? "None")}`}
                title=""
                value={sourceValue}
                options={sourceOptions}
                onChange={chooseSource}
                // Its right edge is the panel's margin: past the details button and the gap before it.
                above={{ width: 224, inset: 40 }}
                face={
                  custom || !source ? (
                    <span>{custom ? "Custom" : "None"}</span>
                  ) : (
                    <>
                      <span aria-hidden className="size-2 rounded-full" style={{ background: source.colour }} />
                      <span>{fileLetter(files.indexOf(source))}</span>
                    </>
                  )
                }
              />
            </div>
          )}
          <button
            type="button"
            className="absolute right-4 top-3 flex size-8 items-center justify-center rounded-[6px] bg-tint text-muted hover:bg-well hover:text-ink pointer-coarse:top-[22px]"
            title="PDF details"
            aria-label={filledIn ? "PDF details, filled in" : "PDF details"}
            aria-expanded={detailsShown}
            onClick={toggleDetails}
          >
            <FileInfoIcon size={16} />
            {filledIn && <span aria-hidden className="absolute right-1 top-1 size-[7px] rounded-full bg-accent" />}
          </button>
        </div>
        {/* Room for a few fields at once, however short the window. */}
        <FoldSection name="export" title="Export" pinned state={[open, setOpen]} className="min-[900px]:!min-h-72">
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
            <details ref={detailsBox} open={detailsOpen} className="group scroll-mt-2 border-t border-line pt-3 max-[899px]:scroll-mb-40">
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
                  <label className="block pb-1">
                    <span className="mb-1 block text-xs text-muted">Use details from</span>
                    <Dropdown
                      className="h-[34px] w-full rounded border border-control bg-surface px-3 text-xs font-medium pointer-coarse:h-11"
                      title=""
                      value={sourceValue}
                      placeholder="Custom"
                      options={sourceOptions}
                      onChange={chooseSource}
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
                      onChange={(event) => edit(key, event.target.value)}
                    />
                  </label>
                ))}
                {custom && (source || (picked === "none" && sources.length > 1)) && (
                  <button
                    type="button"
                    className="block max-w-full truncate rounded pt-1 text-xs font-semibold text-accent-fg underline underline-offset-2 pointer-coarse:min-h-11"
                    onClick={() => setCustom(null)}
                  >
                    Reset to {source ? fileName(source) : "None"}
                  </button>
                )}
              </div>
            </details>
            <details open={textOpen} className="border-t border-line pt-3">
              <summary
                className="flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden pointer-coarse:min-h-11"
                onClick={(event) => {
                  event.preventDefault();
                  setTextOpen(!textOpen);
                }}
              >
                {textHeading()}
              </summary>
              <div className="pt-2.5">{textFields()}</div>
            </details>
          </div>
        </FoldSection>
      </div>

      <div className="shrink-0 border-t border-line bg-surface px-4 pb-4 pt-2 max-[899px]:sticky max-[899px]:bottom-0 max-[899px]:z-30">
        <button
          type="button"
          className="flex min-h-11 w-full items-center gap-2.5 rounded text-left"
          aria-expanded={footOpen}
          aria-controls="export-foot"
          onClick={() => setFootOpen(!footOpen)}
        >
          <span aria-hidden className="flex shrink-0 text-muted">
            <FileIcon size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] leading-tight text-muted">Saves as</span>
            {/* The end of a long name is cut, never its extension. */}
            <span className="flex text-sm font-semibold leading-snug text-ink" title={filled()}>
              <span className="truncate">{filled().replace(/\.pdf$/i, "")}</span>
              <span className="shrink-0">{filled().match(/\.pdf$/i)?.[0]}</span>
            </span>
          </span>
          <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-tint">
            <span className={`flex transition-transform motion-reduce:transition-none ${footOpen ? "" : "rotate-180"}`}>
              <ChevronDownIcon size={16} />
            </span>
          </span>
        </button>
        <div className="empty:hidden [&>:not(:empty)]:mt-2">{status}</div>
        <div id="export-foot">
          {/* One layout for each state. One grows as the other shrinks, and the hidden one is out of reach. */}
          <Fold shown={footOpen}>
            <div className="space-y-2 pt-2">
              {/* The details' title, at hand while they are out of sight. Not in a form, so Enter does nothing. */}
              {pages.length > 0 && !detailsShown && (
                <label className="block rounded-lg bg-tint px-3 py-1.5 focus-within:ring-2 focus-within:ring-inset focus-within:ring-accent-fg">
                  <span className="block text-[11px] leading-tight text-muted">Title</span>
                  <input
                    className="w-full bg-transparent text-[13px] text-ink outline-none placeholder:text-muted/90 focus-visible:outline-none"
                    value={details.title}
                    placeholder="Add a PDF title"
                    autoComplete="off"
                    onChange={(event) => edit("title", event.target.value)}
                  />
                </label>
              )}
              <button title="Merge all the pages into one PDF and save it" type="button" className={`${primary} h-10 w-full`} disabled={disabled} onClick={exportAll}>
                Export as one PDF
              </button>
              <div className="flex gap-2">
                {chosen.length > 0 && !everything && (
                  <button title="Save only the selected pages as a PDF" type="button" className={`${secondary} h-10 min-w-0 flex-1 whitespace-nowrap`} disabled={busy} onClick={exportChosen}>
                    Export selected ({chosen.length})
                  </button>
                )}
                <button
                  title={chosen.length > 0 && !everything ? "Look through the selected pages in a large view" : "Look through all the pages in a large view"}
                  type="button"
                  className={`${secondary} flex h-10 items-center justify-center gap-2 ${chosen.length > 0 && !everything ? "" : "flex-1"}`}
                  disabled={disabled}
                  onClick={onPreview}
                >
                  <EyeIcon size={16} />
                  Preview
                </button>
              </div>
            </div>
          </Fold>
          <Fold shown={!footOpen}>
            <div className="flex gap-2 pt-2">
              <button title="Merge all the pages into one PDF and save it" type="button" className={`${primary} h-10 min-w-0 flex-1 whitespace-nowrap`} disabled={disabled} onClick={exportAll}>
                {chosen.length > 0 && !everything ? "Export all" : "Export as one PDF"}
              </button>
              {chosen.length > 0 && !everything && (
                <button title="Save only the selected pages as a PDF" type="button" className={`${secondary} h-10 whitespace-nowrap`} aria-label={`Export selected (${chosen.length})`} disabled={busy} onClick={exportChosen}>
                  Selected ({chosen.length})
                </button>
              )}
              <button type="button" className={`${secondary} flex h-10 w-11 shrink-0 items-center justify-center !px-0`} aria-label="Preview" title="Preview" disabled={disabled} onClick={onPreview}>
                <EyeIcon size={18} />
              </button>
            </div>
          </Fold>
        </div>
      </div>
    </>
  );
}
