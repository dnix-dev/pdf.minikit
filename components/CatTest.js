"use client";

import { useEffect, useState } from "react";

// One button for each movement the cat can do, to try them without waiting for the routine.
const MOVES = [
  { label: "Walk", hint: "Make the cat walk along its ledge", run: (cat) => cat.play("walk") },
  { label: "Run", hint: "Make the cat run to the end of its ledge and look over the edge", run: (cat) => cat.run() },
  { label: "Look down", hint: "Make the cat walk to the edge and look down", run: (cat) => cat.play("ledge") },
  { label: "Hop", hint: "Make the cat leap to another ledge", run: (cat) => cat.play("hop") },
  { label: "Sit", hint: "Make the cat sit", run: (cat) => cat.play("sit") },
  { label: "Lie", hint: "Make the cat lie down", run: (cat) => cat.play("lie") },
  { label: "Crouch", hint: "Make the cat crouch low, like it is stalking, with its rump wiggling", run: (cat) => cat.play("crouch") },
  { label: "Creep", hint: "Make the cat creep forward in a low crouch, as if stalking", run: (cat) => cat.play("creep") },
  { label: "Scratch", hint: "Make the cat scratch", run: (cat) => cat.play("scratch") },
  { label: "Stretch", hint: "Make the cat stretch", run: (cat) => cat.play("stretch") },
  { label: "Groom", hint: "Make the cat wash itself", run: (cat) => cat.play("lick") },
  { label: "Yawn", hint: "Make the cat yawn", run: (cat) => cat.play("yawn") },
  { label: "Sleep", hint: "Make the cat stretch, lie down and go to sleep", run: (cat) => cat.play("bedtime") },
  { label: "Jump in", hint: "Play the cat's drop in from the edge of the screen again", run: (cat) => cat.play("jump") },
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
      {MOVES.map(({ label, hint, run }) => (
        <button
          key={label}
          type="button"
          title={hint}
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
