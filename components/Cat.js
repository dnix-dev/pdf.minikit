"use client";

import { useEffect, useRef, useState } from "react";
import { createCat3D } from "@/lib/cat3d";

/** True when the person has asked their device for less motion. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

/**
 * The 3D cat from lib/cat3d.js, which draws it on a WebGL canvas it adds to the box.
 *
 * - `mode="roam"`: the home screen cat. The box is as wide as the sheet and its bottom edge is
 *   the ledge the cat stands on, so give it `absolute inset-x-0 bottom-full`.
 * - `mode="wait"`: a small cat that only sits, for the loading box. Give it a size.
 *
 * `size` scales the roaming cat (1 is the home screen's).
 * `intro={false}` skips the roaming cat's entrance jump, for a box that is not the home sheet.
 * `routine` is "landing" (the calm one, in lib/cat-routine.js), "work" (the livelier one for the workspace) or "phone" (it stays on its own ledge).
 * `ceiling` returns a box (the theme switch) with little room under it: the cat walking under it goes into a crouch.
 * `ledges` returns the other boxes (like this one, their bottom edge being a ledge) the roaming cat may hop to.
 * `controlRef` is filled with the cat's controls: `run()` (the run button), `hibernate()`, `wake()` and, for testing, `play(name)`.
 * `hibernating`: the cat is to go to sleep as soon as it has landed, and stay asleep (read when the cat is made). `onWake` is called when a tap on the sleeping cat wakes it.
 * `onTap` is called when the roaming cat is tapped or clicked (the page opens its action wheel round it; ask `controlRef.current.menu(true)` for where the cat is).
 * `onHover` is called when a mouse rests on the roaming cat for a moment: the page opens its action wheel then too.
 * `onAvailable(false)` is called when WebGL is missing. Nothing is drawn then, and the
 * page works without the cat. The cat stops when this is removed.
 */
export default function Cat({ mode = "wait", paused = false, intro = true, size = 1, routine = "landing", className = "", onAvailable, onTap, onHover, onWake, hibernating = false, ledges, ceiling, controlRef }) {
  const box = useRef(null);
  const cat = useRef(null);
  const report = useRef(onAvailable);
  report.current = onAvailable;
  const tap = useRef(onTap);
  tap.current = onTap;
  const hover = useRef(onHover);
  hover.current = onHover;
  const woken = useRef(onWake);
  woken.current = onWake;
  const asleep = useRef(hibernating);
  asleep.current = hibernating;
  const others = useRef(ledges);
  others.current = ledges;
  const low = useRef(ceiling);
  low.current = ceiling;
  const [small, setSmall] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 639px)");
    const update = () => setSmall(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const roam = mode === "roam";
  const scale = roam ? (small ? 0.9 : 1) * size : 0.46;

  useEffect(() => {
    const made = createCat3D(box.current, { mode, scale, intro, routine, onTap: () => tap.current?.(), onHover: () => hover.current?.(), onWake: () => woken.current?.(), hibernate: asleep.current, ledges: () => others.current?.(), ceiling: () => low.current?.() });
    cat.current = made;
    if (controlRef) controlRef.current = made;
    report.current?.(!made.failed);
    return () => {
      made.stop();
      cat.current = null;
      if (controlRef) controlRef.current = null;
    };
  }, [mode, scale, intro, routine, controlRef]);

  useEffect(() => {
    cat.current?.pause(paused);
  }, [paused, mode, scale]);

  // The roaming box is as tall as the cat above its ledge, so the page leaves room for it.
  return <div ref={box} className={`${roam ? "" : "relative"} ${className}`} style={roam ? { height: 128 * scale } : undefined} />;
}
