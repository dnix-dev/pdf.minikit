"use client";

import { useEffect, useState } from "react";

// One button for each movement the cat can do, to try them without waiting for the routine.
const MOVES = [
  { label: "Walk", run: (cat) => cat.play("walk") },
  { label: "Run", run: (cat) => cat.run() },
  { label: "Look down", run: (cat) => cat.play("ledge") },
  { label: "Hop", run: (cat) => cat.play("hop") },
  { label: "Run-hop tour", run: (cat) => cat.play("tour") },
  { label: "Sit", run: (cat) => cat.play("sit") },
  { label: "Lie", run: (cat) => cat.play("lie") },
  { label: "Scratch", run: (cat) => cat.play("scratch") },
  { label: "Stretch", run: (cat) => cat.play("stretch") },
  { label: "Groom", run: (cat) => cat.play("lick") },
  { label: "Yawn", run: (cat) => cat.play("yawn") },
  { label: "Sleep", run: (cat) => cat.play("bedtime") },
  { label: "Jump in", run: (cat) => cat.play("jump") },
];

/**
 * A strip of test buttons for the cat, one for each movement, that sits in the header beside the logo. It shows while developing, or on any page opened with `?cattest`
 * in its address, and never in the finished site otherwise. `controlRef` is the cat's controls (see Cat.js).
 */
export default function CatTest({ controlRef }) {
  const [on, setOn] = useState(process.env.NODE_ENV !== "production");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("cattest")) setOn(true);
  }, []);
  if (!on) return null;
  return (
    <div role="group" aria-label="Cat test" className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-1 max-[899px]:hidden">
      <span className="shrink-0 pr-1 text-xs font-semibold text-muted">Cat test</span>
      {MOVES.map(({ label, run }) => (
        <button
          key={label}
          type="button"
          className="h-7 shrink-0 rounded border border-control bg-surface px-2.5 text-xs font-medium text-ink hover:bg-tint"
          onClick={() => {
            const cat = controlRef.current;
            if (cat) run(cat);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
