"use client";

import { useId, useRef, useState } from "react";

const hasFiles = (event) => Array.from(event.dataTransfer?.types ?? []).includes("Files");

/**
 * The card after the last page: one button that adds files at the end. It reads as an empty page, fills in
 * on hover and focus, and takes files dragged in from the computer (not page cards being reordered).
 * `types` is the app's one list of accepted file types, written out for people.
 */
export default function AddTile({ total, types, disabled, onClick, onDropFiles, compact = false }) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const hintId = useId();
  const hint = `${types}. Documents are turned into PDF pages.`;

  return (
    <button
      type="button"
      aria-label={compact ? "Add pages" : "Add files at end"}
      title={hint}
      aria-describedby={hintId}
      disabled={disabled}
      onClick={onClick}
      onDragEnter={(event) => {
        if (!hasFiles(event) || disabled) return;
        depth.current += 1;
        setOver(true);
      }}
      onDragOver={(event) => {
        if (hasFiles(event) && !disabled) event.preventDefault();
      }}
      onDragLeave={(event) => {
        if (!hasFiles(event)) return;
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setOver(false);
      }}
      onDrop={(event) => {
        if (!hasFiles(event)) return;
        depth.current = 0;
        setOver(false);
        if (disabled) return;
        event.preventDefault();
        // The workspace would add the same files again.
        event.stopPropagation();
        onDropFiles(event.dataTransfer.files);
      }}
      data-add-tile
      className={`group/add flex w-full flex-col rounded border border-transparent p-2 pb-2.5 text-left transition-colors duration-150 disabled:opacity-40 phone:rounded-[8px] phone:border-dashed phone:border-control phone:p-1.5 ${
        over
          ? "bg-[color-mix(in_srgb,var(--ink)_9%,var(--surface))]"
          : "bg-transparent hover:bg-[color-mix(in_srgb,var(--ink)_4%,var(--surface))]"
      }`}
    >
      {compact ? (
        <span className="flex min-h-[210px] short:min-h-[140px] w-full flex-col items-center justify-center gap-2 text-sm font-medium text-ink">
          <span aria-hidden className="flex size-10 items-center justify-center rounded-full bg-tint text-xl leading-none">+</span>
          Add pages
        </span>
      ) : (
      <>
      <span className="relative flex aspect-square w-full items-center justify-center">
        <span
          className={`relative block h-[120px] w-[90px] transition-transform duration-150 ${over ? "-translate-y-1 drop-shadow-[0_8px_10px_rgba(0,0,0,0.18)] motion-reduce:translate-y-0" : ""}`}
        >
          <svg viewBox="0 0 90 120" className="absolute inset-0 size-full overflow-visible" fill="none" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
            <path
              d="M1 1H62L89 28V119H1Z"
              className={`transition-colors duration-150 ${
                over
                  ? "fill-surface stroke-ink"
                  : `fill-transparent stroke-control [stroke-dasharray:5_4] group-hover/add:fill-surface group-hover/add:stroke-ink group-hover/add:[stroke-dasharray:none] group-focus-visible/add:fill-surface group-focus-visible/add:stroke-ink group-focus-visible/add:[stroke-dasharray:none]`
              }`}
            />
            <path
              d="M62 1V28H89"
              className={`transition-colors duration-150 ${over ? "stroke-ink" : `stroke-control [stroke-dasharray:5_4] group-hover/add:stroke-ink group-hover/add:[stroke-dasharray:none] group-focus-visible/add:stroke-ink group-focus-visible/add:[stroke-dasharray:none]`}`}
            />
          </svg>
          <span
            className={`absolute left-1/2 top-1/2 flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border transition-colors duration-150 ${
              over ? "border-accent-fg bg-accent text-on-accent" : `border-control bg-surface text-ink group-hover/add:border-accent-fg group-hover/add:bg-accent group-hover/add:text-on-accent group-focus-visible/add:border-accent-fg group-focus-visible/add:bg-accent group-focus-visible/add:text-on-accent`
            }`}
          >
            <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M8 3v10M3 8h10" />
            </svg>
          </span>
        </span>
      </span>
      <span className="mt-2 flex items-baseline justify-between gap-2 whitespace-nowrap px-1 text-sm">
        {over ? (
          <>
            <span className="shrink-0 font-medium text-ink">Drop to add</span>
            <span className="min-w-0 truncate text-xs text-muted">After page {total}</span>
          </>
        ) : (
          <>
            <span className="shrink-0 font-medium text-ink">Add at end</span>
            <span className="min-w-0 truncate text-xs text-muted">
              <span className="group-hover/add:hidden group-focus-visible/add:hidden">Docs, images</span>
              <span className="hidden group-hover/add:inline group-focus-visible/add:inline">Choose files</span>
            </span>
          </>
        )}
      </span>
      </>
      )}
      <span id={hintId} className="sr-only">
        {hint}
      </span>
    </button>
  );
}
