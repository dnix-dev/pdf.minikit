"use client";

import { useEffect, useRef, useState } from "react";

/** How far down the handle is pulled before letting go closes the sheet. */
const PULL = 60;

/**
 * A phone's sheet from the foot of the screen, over a dimmed page. It is a modal `<dialog>`, so focus stays in
 * it. The backdrop, Esc and a swipe down on the handle close it, and focus goes back to `opener`, the button
 * that opened it. The body scrolls; `footer` stays put.
 */
export default function BottomSheet({ title, onClose, opener, footer, children }) {
  const dialog = useRef(null);
  const from = useRef(null);
  const [pulled, setPulled] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    if (!element.open) element.showModal();
    element.querySelector("[data-autofocus]")?.focus();
    return () => {
      element.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  const release = () => {
    from.current = null;
    if (pulled > PULL) onClose();
    else setPulled(0);
  };

  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // The page's own shortcuts must not hear keys pressed in here: Esc would also clear the selection.
      onKeyDown={(event) => event.stopPropagation()}
      // Only the backdrop reports the dialog itself as the target.
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className="mx-auto mb-0 mt-auto max-h-[85dvh] w-full max-w-full overflow-hidden rounded-t-[20px] bg-surface p-0 text-ink shadow-sheet backdrop:bg-black/40"
      // Moved only while pulled: a transform would also move the drop-down menus drawn in here.
      style={pulled ? { transform: `translateY(${pulled}px)` } : undefined}
    >
      <div className="flex max-h-[85dvh] flex-col">
        <button
          type="button"
          aria-label="Close"
          className="flex h-10 w-full shrink-0 touch-none items-center justify-center"
          onClick={onClose}
          onPointerDown={(event) => {
            from.current = event.clientY;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => from.current !== null && setPulled(Math.max(0, event.clientY - from.current))}
          onPointerUp={release}
          onPointerCancel={release}
        >
          <span aria-hidden className="h-1 w-9 rounded-full bg-control" />
        </button>
        <h2 className="shrink-0 px-4 pb-3 font-display text-lg font-bold leading-tight">{title}</h2>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3 pt-0.5">{children}</div>
        <div className="shrink-0 space-y-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1">{footer}</div>
      </div>
    </dialog>
  );
}
