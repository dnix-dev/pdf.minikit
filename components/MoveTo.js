"use client";

import { useId, useState } from "react";
import { ArrowRightIcon } from "./PreviewIcons";

/** Sends pages straight to a page number, which dragging cannot do in a long document. */
/** `stacked` puts the label above the box and button, for the preview's side panel. */
export default function MoveTo({ total, disabled, onMove, className, stacked = false }) {
  const id = useId();
  const [typed, setTyped] = useState("");

  function submit(event) {
    event.preventDefault();
    const wanted = Number.parseInt(typed, 10);
    if (!wanted) return;
    onMove(Math.min(Math.max(wanted, 1), total));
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
            type="number"
            inputMode="numeric"
            min="1"
            max={total}
            placeholder={`1–${total}`}
            className="h-10 min-w-0 flex-1 rounded border border-control bg-surface px-3 text-base text-ink placeholder:text-muted disabled:opacity-40 lg:text-sm pointer-coarse:h-11"
            value={typed}
            disabled={disabled}
            onChange={(event) => setTyped(event.target.value)}
          />
          <button title="Move the selected pages to this position" type="submit" className={className} disabled={disabled || !typed}>
            Move
          </button>
        </div>
      </form>
    );
  }

  return (
    <form
      title={`Move the selected pages to a position, 1 to ${total}`}
      className="flex h-10 items-stretch overflow-hidden rounded border border-control bg-surface focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent pointer-coarse:h-11"
      onSubmit={submit}
    >
      <input
        type="number"
        inputMode="numeric"
        min="1"
        max={total}
        aria-label="Move to position"
        placeholder="#"
        className="w-12 min-w-0 bg-transparent px-2 text-center text-base text-ink outline-none placeholder:text-muted disabled:opacity-40 lg:text-sm"
        value={typed}
        disabled={disabled}
        onChange={(event) => setTyped(event.target.value)}
      />
      <button
        type="submit"
        aria-label="Move"
        title="Move the selected pages to this position"
        className="flex w-10 items-center justify-center border-l border-control text-ink hover:bg-tint disabled:text-muted disabled:opacity-60 disabled:hover:bg-transparent"
        disabled={disabled || !typed}
      >
        <ArrowRightIcon size={16} />
      </button>
    </form>
  );
}
