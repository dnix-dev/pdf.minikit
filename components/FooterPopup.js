"use client";

import { useEffect, useRef } from "react";
import { announcePopup, closeWhenOtherOpens } from "@/lib/popups";
import { CloseIcon } from "./PreviewIcons";
import useKeepInWindow from "./useKeepInWindow";

/** The note that opens above a link in the page's foot ("Keyboard shortcuts", "How to check this"). It stays inside the window, and has a button over its top corner that closes it, so the text is all its own. */
export default function FooterPopup({ children }) {
  const note = useRef(null);
  useKeepInWindow(note);
  // Opening it closes the other popups, and another popup opening closes it.
  useEffect(() => {
    const details = note.current?.closest("details");
    if (!details) return undefined;
    const opened = () => details.open && announcePopup(details);
    details.addEventListener("toggle", opened);
    const stop = closeWhenOtherOpens(details, () => { details.open = false; });
    return () => {
      details.removeEventListener("toggle", opened);
      stop();
    };
  }, []);
  const close = () => {
    const details = note.current?.closest("details");
    if (!details) return;
    details.open = false;
    details.querySelector("summary")?.focus();
  };
  return (
    <p ref={note} className="absolute bottom-full right-0 z-30 mb-2 w-80 max-w-[calc(100vw-2.5rem)] rounded-lg border border-line bg-surface p-4 text-muted shadow-sheet">
      <button
        type="button"
        aria-label="Close"
        title="Close"
        data-popup-close
        onClick={close}
        className="absolute -right-2.5 -top-2.5 inline-flex size-6 items-center justify-center rounded-full border border-line bg-surface text-muted shadow-sheet hover:bg-tint hover:text-ink pointer-coarse:-right-3 pointer-coarse:-top-3 pointer-coarse:size-9"
      >
        <CloseIcon size={14} />
      </button>
      {children}
    </p>
  );
}
