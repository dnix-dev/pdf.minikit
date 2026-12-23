"use client";

import { useState } from "react";

/** Sends pages straight to a page number, which dragging cannot do in a long document. */
export default function MoveTo({ total, disabled, onMove, className }) {
  const [typed, setTyped] = useState("");

  function submit(event) {
    event.preventDefault();
    const wanted = Number.parseInt(typed, 10);
    if (!wanted) return;
    onMove(Math.min(Math.max(wanted, 1), total));
    setTyped("");
  }

  return (
    <form className="flex items-center gap-1" onSubmit={submit}>
      <label className="flex h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-control pl-2.5 text-xs font-medium pointer-coarse:min-h-11">
        Move to #
        <input
          type="number"
          inputMode="numeric"
          min="1"
          max={total}
          placeholder={`1–${total}`}
          className="h-full w-20 rounded-r-lg bg-transparent px-1.5 text-base text-ink disabled:opacity-40 lg:text-xs"
          value={typed}
          disabled={disabled}
          onChange={(event) => setTyped(event.target.value)}
        />
      </label>
      <button type="submit" className={className} disabled={disabled || !typed}>
        Move
      </button>
    </form>
  );
}
