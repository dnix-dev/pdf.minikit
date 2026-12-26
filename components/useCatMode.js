"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { forgetCat } from "@/lib/cat3d";

const KEY = "minikit-cat-mode";
/** The cat goes to sleep by itself after this long without the mouse, keys or touches. */
export const CAT_IDLE_MINUTES = 10;
/** Taking the cat away and bringing it back can only be done so often: a pause after each, and a longer one after a run of them. */
const PAUSE_MS = 3000, BURST = 4, BURST_MS = 30000, BURST_PAUSE_MS = 20000;
/** The sleep, hibernate and wake buttons rest for a moment too. */
const SHORT_MS = 1200;

function read() {
  try {
    const v = localStorage.getItem(KEY);
    return v === "hibernating" || v === "removed" ? v : "on";
  } catch {
    return "on";
  }
}
function write(mode) {
  try {
    if (mode === "on") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, mode);
  } catch {
    /* only until the page is closed */
  }
}

/**
 * Whether the cat is on the page: `"on"`, `"hibernating"` (asleep until it is woken) or `"removed"`, kept in this browser. It is `null` until the browser has been asked.
 * `controlRef` is the cat's controls (see Cat.js). `paused` stops the cat falling asleep by itself while it is paused.
 * Removing the cat makes the device forget where it was and what it was doing, and taking it away or bringing it back can only be done now and then (`locked`).
 */
export default function useCatMode(controlRef, paused) {
  const [mode, setMode] = useState(null);
  const [lockEnd, setLockEnd] = useState(0);
  const modeRef = useRef(null);
  modeRef.current = mode;
  const history = useRef([]);
  const until = useRef(0);

  useEffect(() => setMode(read()), []);
  // The cat is taken away first (which is what saves its place), then the device forgets it.
  useEffect(() => {
    if (mode === "removed") forgetCat();
  }, [mode]);

  const lock = useCallback((ms) => {
    until.current = Math.max(until.current, Date.now() + ms);
    setLockEnd(until.current);
  }, []);
  // The lock lifts when its time is up, whichever lock was the last to be set.
  useEffect(() => {
    if (!lockEnd) return undefined;
    const timer = setTimeout(() => setLockEnd((end) => (end === lockEnd ? 0 : end)), Math.max(0, lockEnd - Date.now()) + 20);
    return () => clearTimeout(timer);
  }, [lockEnd]);
  const locked = lockEnd > 0;

  const set = useCallback((next) => {
    write(next);
    setMode(next);
  }, []);

  // Taking away and bringing back: not while resting, and a run of them rests longer.
  const toggle = useCallback(
    (next) => {
      if (Date.now() < until.current || modeRef.current === next) return false;
      const now = Date.now();
      history.current = history.current.filter((t) => now - t < BURST_MS).concat(now);
      set(next);
      lock(history.current.length >= BURST ? BURST_PAUSE_MS : PAUSE_MS);
      if (history.current.length >= BURST) history.current = [];
      return true;
    },
    [lock, set],
  );
  const remove = useCallback(() => toggle("removed"), [toggle]);
  const show = useCallback(() => toggle("on"), [toggle]);

  const rest = useCallback(() => {
    if (Date.now() < until.current) return false;
    lock(SHORT_MS);
    return true;
  }, [lock]);
  const hibernate = useCallback(() => {
    if (modeRef.current !== "on" || !rest()) return;
    set("hibernating");
    controlRef.current?.hibernate();
  }, [controlRef, rest, set]);
  const wake = useCallback(() => {
    if (modeRef.current !== "hibernating" || !rest()) return;
    set("on");
    controlRef.current?.wake();
  }, [controlRef, rest, set]);
  const nap = useCallback(() => {
    if (modeRef.current !== "on" || !rest()) return;
    controlRef.current?.play("bedtime");
  }, [controlRef, rest]);
  /** The cat was woken by a tap on it (it has woken itself already). */
  const woken = useCallback(() => {
    if (modeRef.current === "hibernating") set("on");
  }, [set]);

  // Asleep after a while with nobody about: the same as hibernating.
  useEffect(() => {
    if (mode !== "on" || paused) return undefined;
    let last = Date.now();
    const seen = () => {
      last = Date.now();
    };
    const events = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"];
    events.forEach((name) => window.addEventListener(name, seen, { passive: true }));
    const timer = setInterval(() => {
      if (Date.now() - last >= CAT_IDLE_MINUTES * 60000) {
        set("hibernating");
        controlRef.current?.hibernate();
      }
    }, 15000);
    return () => {
      events.forEach((name) => window.removeEventListener(name, seen));
      clearInterval(timer);
    };
  }, [mode, paused, controlRef, set]);

  return { mode, locked, remove, show, hibernate, wake, nap, woken };
}
