"use client";

import { useId, useState } from "react";
import { ArrowRightIcon } from "./PreviewIcons";

/** Sends pages straight to a page number, which dragging cannot do in a long document. */
/** `stacked` puts the label above the box and button, for the preview's side panel. */
export default function MoveTo({ total, disabled, onMove, className, stacked = false }) {
  const id = useId();
  const [typed, setTyped] = useState("");

  // Only digits can be typed, and no more than the page count has. A number outside 1 to the page
  // count can still be typed, but it shows red and cannot be sent.
  const wanted = typed ? Number.parseInt(typed, 10) : 0;
  const invalid = typed !== "" && (wanted < 1 || wanted > total);
  const hint = `Enter a page number from 1 to ${total}`;
  const change = (event) => setTyped(event.target.value.replace(/\D/g, "").slice(0, String(total).length));
  const field = {
    type: "text",
    inputMode: "numeric",
    pattern: "[0-9]*",
    autoComplete: "off",
    maxLength: String(total).length,
    "aria-invalid": invalid || undefined,
    "aria-describedby": invalid ? `${id}-hint` : undefined,
    value: typed,
    disabled,
    onChange: change,
  };

  function submit(event) {
    event.preventDefault();
    if (!typed || invalid) return;
    onMove(wanted);
    setTyped("");
  }

  if (stacked) {
    return (
      <form className="flex flex-col gap-1.5" onSubmit={submit}>
        <label htmlFor={`${id}-move`} className="text-[13px] text-muted">
          Move to position
        </label>
        <div className="flex gap-2">
          <input
            id={`${id}-move`}
            {...field}
            placeholder={`1–${total}`}
            className={`h-10 min-w-0 flex-1 rounded border bg-surface px-3 text-base placeholder:text-muted disabled:opacity-40 lg:text-sm pointer-coarse:h-11 ${invalid ? "border-red-600 text-red-600 dark:border-red-400 dark:text-red-400" : "border-control text-ink"}`}
          />
          <button title="Move the selected pages to this position" type="submit" className={className} disabled={disabled || !typed || invalid}>
            Move
          </button>
        </div>
        {invalid && (
          <p id={`${id}-hint`} className="text-xs text-red-600 dark:text-red-400">
            {hint}
          </p>
        )}
      </form>
    );
  }

  return (
    <form
      title={invalid ? hint : `Move the selected pages to a position, 1 to ${total}`}
      className={`flex h-10 items-stretch overflow-hidden rounded border bg-surface pointer-coarse:h-11 ${invalid ? "border-red-600 dark:border-red-400" : "border-control"}`}
      onSubmit={submit}
    >
      <input
        {...field}
        aria-label="Move to position"
        placeholder="#"
        className={`w-12 min-w-0 bg-transparent px-2 text-center text-base outline-none placeholder:text-muted disabled:opacity-40 lg:text-sm ${invalid ? "text-red-600 dark:text-red-400" : "text-ink"}`}
      />
      {invalid && <span id={`${id}-hint`} className="sr-only">{hint}</span>}
      <button
        type="submit"
        aria-label="Move"
        title="Move the selected pages to this position"
        className="flex w-10 items-center justify-center border-l border-control text-ink hover:bg-tint disabled:text-muted disabled:opacity-60 disabled:hover:bg-transparent"
        disabled={disabled || !typed || invalid}
      >
        <ArrowRightIcon size={16} />
      </button>
    </form>
  );
}
