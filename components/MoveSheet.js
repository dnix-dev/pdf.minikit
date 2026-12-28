"use client";

import { useState } from "react";
import BottomSheet from "./BottomSheet";

/** A phone's sheet for sending pages to a position, 1 to `total`. */
export default function MoveSheet({ title, total, opener, onClose, onMove }) {
  const [typed, setTyped] = useState("");
  const wanted = typed ? Number.parseInt(typed, 10) : 0;
  const valid = wanted >= 1 && wanted <= total;

  return (
    <BottomSheet
      title={title}
      opener={opener}
      onClose={onClose}
      footer={
        <button type="submit" form="move-pages" className="flex h-12 w-full items-center justify-center rounded-[10px] bg-accent text-sm font-semibold text-on-accent disabled:opacity-40" disabled={!valid}>
          Move
        </button>
      }
    >
      <form
        id="move-pages"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return;
          onMove(wanted);
          onClose();
        }}
      >
        <label className="flex h-12 items-center rounded-[10px] bg-tint pl-3 focus-within:ring-2 focus-within:ring-accent-fg">
          <span className="w-[72px] shrink-0 text-xs text-muted">Position</span>
          <input
            data-autofocus
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            className="h-full min-w-0 flex-1 rounded-[10px] bg-transparent pr-3 text-base text-ink"
            value={typed}
            aria-invalid={(typed !== "" && !valid) || undefined}
            aria-describedby="move-range"
            onChange={(event) => setTyped(event.target.value.replace(/\D/g, "").slice(0, String(total).length))}
          />
        </label>
        <p id="move-range" className={`pt-2 text-center text-xs ${typed && !valid ? "text-red-600 dark:text-red-400" : "text-muted"}`}>
          1 to {total}
        </p>
      </form>
    </BottomSheet>
  );
}
