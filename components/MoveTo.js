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
    <form className="flex items-center gap-2" onSubmit={submit}>
      <label className="flex items-center gap-2 text-sm">
        Move to page
        <input
          type="number"
          inputMode="numeric"
          min="1"
          max={total}
          placeholder={`1–${total}`}
          className="w-20 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-base disabled:opacity-40 lg:text-sm dark:border-stone-700 dark:bg-stone-900"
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
