"use client";

import { useLayoutEffect } from "react";

/** The room kept between a popup and the edge of the window. */
export const EDGE = 12;

/** The popup and its close button, which sits half over a corner of it: all of it has to be in the window. */
function reach(el) {
  const box = el.getBoundingClientRect();
  const close = el.querySelector("[data-popup-close]")?.getBoundingClientRect();
  if (!close) return box;
  const left = Math.min(box.left, close.left);
  const right = Math.max(box.right, close.right);
  const top = Math.min(box.top, close.top);
  return { left, right, top, height: Math.max(box.bottom, close.bottom) - top };
}

/**
 * Keeps a popup that opens from a link or a button inside the window, with a gap of EDGE at the sides: it is anchored to
 * its link, so a link near the left of a narrow screen would otherwise push it off the screen. It is slid sideways
 * by as much as it needs. A popup that opens above its link and has no room there (a short window) opens below it, if it fits there.
 * The popup of a <details> is fitted as the <details> opens, before the next paint, and every popup again when the window is resized.
 * `active` is false while a popup that is only drawn when it is open (a menu) is not there.
 */
export default function useKeepInWindow(ref, active = true) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !active) return;
    const fit = () => {
      if (!el.getClientRects().length) return;   // a closed <details> draws nothing
      for (const property of ["translate", "top", "bottom", "marginTop", "marginBottom"]) el.style[property] = "";
      let box = reach(el);
      const link = el.parentElement?.getBoundingClientRect();
      if (box.top < EDGE && link && box.height <= window.innerHeight - link.bottom - EDGE - 8) {
        el.style.top = "100%";
        el.style.bottom = "auto";
        el.style.marginBottom = "0";
        el.style.marginTop = "0.75rem";   // room for the close button that sits over the top corner
        box = reach(el);
      }
      const room = window.innerWidth - EDGE;
      const shift = box.left < EDGE ? EDGE - box.left : box.right > room ? room - box.right : 0;
      if (shift) el.style.translate = `${shift}px 0`;
    };
    fit();
    const host = el.closest("details");
    const opened = host ? new MutationObserver(fit) : null;
    opened?.observe(host, { attributes: true, attributeFilter: ["open"] });
    window.addEventListener("resize", fit);
    return () => {
      opened?.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [ref, active]);
}
