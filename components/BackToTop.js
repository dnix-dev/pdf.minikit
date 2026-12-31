"use client";

import { useEffect, useState } from "react";
import { ChevronUpIcon } from "./PreviewIcons";

/** How far down, in pixels, before there is anywhere worth going back from. */
const FAR = 160;

/**
 * A button that scrolls back to the top, there once something has been scrolled. `target` is a ref to the
 * part that scrolls; without one it is the window.
 */
export default function BackToTop({ target, className = "" }) {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const element = target?.current;
    const source = element ?? window;
    const read = () => setShown((element ? element.scrollTop : window.scrollY) > FAR);
    read();
    source.addEventListener("scroll", read, { passive: true });
    return () => source.removeEventListener("scroll", read);
  }, [target]);

  if (!shown) return null;
  return (
    <button
      type="button"
      className={`z-20 flex size-11 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-sheet ${className}`}
      aria-label="Back to top"
      onClick={() => (target?.current ?? window).scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}
    >
      <ChevronUpIcon size={20} />
    </button>
  );
}
