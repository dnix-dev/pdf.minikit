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
    // The sheet itself, unless a field asks: a phone would otherwise draw a focus box round the handle.
    (element.querySelector("[data-autofocus]") ?? element).focus();
    return () => {
      element.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  // An on-screen keyboard can cover the foot of the page (an iPhone's number pad has no key that would
  // submit), so the sheet is lifted to sit above it.
  const [keyboard, setKeyboard] = useState(null);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const fit = () => {
      const covered = Math.round(window.innerHeight - view.height - view.offsetTop);
      // Zoomed in by hand also shrinks what is seen, and is left alone.
      setKeyboard(view.scale <= 1.01 && covered > 60 ? { covered, height: Math.round(view.height) } : null);
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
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
      tabIndex={-1}
      data-no-outline
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // The page's own shortcuts must not hear keys pressed in here: Esc would also clear the selection.
      onKeyDown={(event) => event.stopPropagation()}
      // Only the backdrop reports the dialog itself as the target.
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className="mx-auto mb-0 mt-auto max-h-[85dvh] w-full max-w-full tablet:max-w-xl overflow-hidden rounded-t-[20px] bg-surface p-0 text-ink shadow-sheet backdrop:bg-black/40"
      // Moved only while pulled: a transform would also move the drop-down menus drawn in here.
      style={{
        ...(pulled ? { transform: `translateY(${pulled}px)` } : null),
        ...(keyboard ? { marginBottom: keyboard.covered, maxHeight: keyboard.height } : null),
      }}
    >
      <div className="flex max-h-[85dvh] flex-col" style={keyboard ? { maxHeight: keyboard.height } : undefined}>
        <button
          type="button"
          aria-label="Close"
          // Keyboard focus rings the handle that is seen, not the whole width.
          data-no-outline
          className="group/handle flex h-10 w-full shrink-0 touch-none items-center justify-center"
          onClick={onClose}
          onPointerDown={(event) => {
            from.current = event.clientY;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => from.current !== null && setPulled(Math.max(0, event.clientY - from.current))}
          onPointerUp={release}
          onPointerCancel={release}
        >
          <span aria-hidden className="h-1 w-9 rounded-full bg-control group-focus-visible/handle:outline-2 group-focus-visible/handle:outline-offset-4 group-focus-visible/handle:outline-accent-fg" />
        </button>
        <h2 className="shrink-0 px-4 pb-3 pt-1 font-display text-lg font-bold leading-tight">{title}</h2>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3 pt-0.5">{children}</div>
        <div className="shrink-0 space-y-2 px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] short:pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-1">{footer}</div>
      </div>
    </dialog>
  );
}
