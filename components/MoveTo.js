"use client";

import { useId, useState } from "react";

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
          <button type="submit" className={className} disabled={disabled || !typed}>
            Move
          </button>
        </div>
      </form>
    );
  }

  return (
    <form
      className="flex h-10 items-stretch overflow-hidden rounded border border-control bg-surface focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent pointer-coarse:h-11"
      onSubmit={submit}
    >
      <input
        type="number"
        inputMode="numeric"
        min="1"
        max={total}
        aria-label="Move to position"
        placeholder={`Move to # 1–${total}`}
        className="w-40 min-w-0 bg-transparent px-3 text-base text-ink outline-none placeholder:text-muted disabled:opacity-40 lg:text-sm"
        value={typed}
        disabled={disabled}
        onChange={(event) => setTyped(event.target.value)}
      />
      <button
        type="submit"
        className="border-l border-control px-3 text-sm font-medium text-ink hover:bg-tint disabled:text-muted disabled:opacity-60 disabled:hover:bg-transparent"
        disabled={disabled || !typed}
      >
        Move
      </button>
    </form>
  );
}
