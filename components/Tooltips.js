"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { EDGE } from "./useKeepInWindow";

const SELECTOR = "[title], [data-tip]";
const DELAY = 450;

// A tip on an element with `data-tip-once="name"` is shown once, then never again, on any element with that name.
const seen = new Set();   // for when storage is blocked: seen until the page is closed
function alreadySeen(name) {
  try {
    return seen.has(name) || localStorage.getItem(`tip-seen:${name}`) !== null;
  } catch {
    return seen.has(name);
  }
}
function markSeen(name) {
  seen.add(name);
  try {
    localStorage.setItem(`tip-seen:${name}`, "1");
  } catch {
    // Storage can be blocked.
  }
}

// Takes the text over from the browser's own tooltip: the `title` is moved to `data-tip`, so the browser has nothing left to show.
// A button with no text and no name of its own keeps the words as its name for screen readers.
function tipOf(element) {
  const title = element.getAttribute("title");
  if (title) {
    if (!element.hasAttribute("aria-label") && !element.textContent.trim()) element.setAttribute("aria-label", title);
    element.setAttribute("data-tip", title);
    element.removeAttribute("title");
  }
  return element.getAttribute("data-tip") || "";
}

/**
 * Draws the page's own tooltips, in place of the browser's. Mount it once. It reads every element with a `title` (so the
 * buttons keep writing `title="..."`): the tip shows after a short hover with the mouse, at once on keyboard focus, and
 * goes away on a press, a scroll, a key or when the pointer leaves. It sits above the element, or below it near the top
 * of the screen, and inside an open dialog, which is above the rest of the page.
 */
export default function Tooltips() {
  const [tip, setTip] = useState(null);
  const [place, setPlace] = useState(null);
  const box = useRef(null);

  useEffect(() => {
    let over = null;
    let timer = 0;
    const hide = () => {
      clearTimeout(timer);
      over = null;
      setTip(null);
    };
    const show = (element) => {
      const text = tipOf(element);
      const once = element.dataset.tipOnce;
      if (!text || !element.isConnected || (once && alreadySeen(once))) return;
      if (once) markSeen(once);
      setTip({ text, rect: element.getBoundingClientRect() });
    };
    // Looked up from the point under the mouse, since a disabled button reports no events of its own.
    const move = (event) => {
      if (event.pointerType === "touch") return;
      const element = document.elementFromPoint(event.clientX, event.clientY)?.closest(SELECTOR) ?? null;
      if (element === over) return;
      hide();
      over = element;
      if (element && tipOf(element)) timer = window.setTimeout(() => show(element), DELAY);
    };
    const focus = (event) => {
      const element = event.target.closest?.(SELECTOR);
      if (element && element.matches(":focus-visible")) {
        hide();
        show(element);
      }
    };
    const key = (event) => event.key === "Escape" && hide();
    const opts = { capture: true, passive: true };
    document.addEventListener("pointermove", move, opts);
    document.addEventListener("pointerdown", hide, opts);
    document.addEventListener("scroll", hide, opts);
    document.addEventListener("wheel", hide, opts);
    document.addEventListener("focusin", focus, opts);
    document.addEventListener("focusout", hide, opts);
    document.addEventListener("keydown", key, opts);
    document.documentElement.addEventListener("pointerleave", hide);
    window.addEventListener("hide-tooltips", hide);   // something else (a menu opening) is taking the tooltip's place
    return () => {
      hide();
      document.removeEventListener("pointermove", move, opts);
      document.removeEventListener("pointerdown", hide, opts);
      document.removeEventListener("scroll", hide, opts);
      document.removeEventListener("wheel", hide, opts);
      document.removeEventListener("focusin", focus, opts);
      document.removeEventListener("focusout", hide, opts);
      document.removeEventListener("keydown", key, opts);
      document.documentElement.removeEventListener("pointerleave", hide);
      window.removeEventListener("hide-tooltips", hide);
    };
  }, []);

  // Placed once it is on the page and its size is known.
  useLayoutEffect(() => {
    if (!tip || !box.current) return setPlace(null);
    const { width, height } = box.current.getBoundingClientRect();
    const { rect } = tip;
    const above = rect.top - height - 8 >= EDGE;
    setPlace({
      left: Math.max(EDGE, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - EDGE)),
      top: above ? rect.top - height - 8 : Math.min(rect.bottom + 8, window.innerHeight - height - EDGE),
    });
  }, [tip]);

  if (!tip) return null;
  return createPortal(
    <div
      ref={box}
      role="tooltip"
      className="pointer-events-none fixed z-[300] max-w-[min(18rem,calc(100vw-1.5rem))] rounded bg-ink px-2.5 py-1.5 text-xs font-medium leading-snug text-surface shadow-sheet"
      style={place ?? { left: 0, top: 0, visibility: "hidden" }}
    >
      {tip.text}
    </div>,
    document.querySelector("dialog[open]") ?? document.body,
  );
}
