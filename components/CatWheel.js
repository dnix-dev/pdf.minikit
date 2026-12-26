"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A wheel round the cat, like picking a weapon in a game: a ring cut into four wedges (run, walk, sleep
 * and groom), each with its icon. The wedge you point at grows and its name shows in the middle, below the cat.
 *
 * It is drawn in a fixed layer over the page, centred on `anchor` ({ x, y, scale } in page pixels, from the cat).
 * - `pinned` (opened by a tap or a click on the cat): pressing anywhere outside it closes it (the press still reaches whatever is under it).
 * - not pinned (opened by resting the mouse on the cat): it closes by itself when the mouse moves away from it.
 * Escape, scrolling, resizing or dragging a file over the page also close it without choosing.
 * Arrow keys move between the wedges, Enter or Space chooses, and Tab stays inside the wheel.
 * The page behind is never changed: choosing only tells the cat what to do.
 */

// Each wedge: the angle of its middle (degrees, 0 = right, 90 = down) and its arrow key.
const BASE = [
  { id: "run", label: "Run", key: "ArrowUp" },
  { id: "walk", label: "Walk", key: "ArrowRight" },
  { id: "sleep", label: "Sleep", key: "ArrowDown" },
  { id: "groom", label: "Groom", key: "ArrowLeft" },
];

// With a second ledge in reach there is a fifth wedge, the hop, so the five share the ring (and the key is H).
const HOP = { id: "hop", label: "Hop", key: "h" };
const ANGLES = { 4: [-90, 0, 90, 180], 5: [-90, -18, 54, 126, 198] };
const spanOf = (count) => (count > 4 ? 33 : 41); // half the angle of a wedge, so there is a small gap between wedges
const rad = (deg) => (deg * Math.PI) / 180;

/** The outline of one ring segment centred on `angle`, between the radii `ri` and `ro`, round the point (c, c). */
function wedgePath(angle, ri, ro, c, span) {
  const a1 = rad(angle - span);
  const a2 = rad(angle + span);
  const p = (r, a) => `${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}`;
  return `M ${p(ro, a1)} A ${ro} ${ro} 0 0 1 ${p(ro, a2)} L ${p(ri, a2)} A ${ri} ${ri} 0 0 0 ${p(ri, a1)} Z`;
}

function Icon({ id, x, y, size }) {
  const common = { x: x - size / 2, y: y - size / 2, width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
  if (id === "run") {
    return (
      <svg {...common}>
        <circle cx="15" cy="4.5" r="1.8" />
        <path d="M13.5 8 11 14l3.5 2.5-.5 4M11 14l-2.5 4-4 .5M13.5 8l3.5 2.5 2.5-1M13.5 8 10 9.5 8 12" />
      </svg>
    );
  }
  if (id === "walk") {
    // two paw prints, one behind the other
    return (
      <svg {...common}>
        <ellipse cx="7.5" cy="16.5" rx="2.7" ry="2.3" />
        <circle cx="4.2" cy="12" r="1.1" />
        <circle cx="6.6" cy="10.4" r="1.1" />
        <circle cx="9.4" cy="10.4" r="1.1" />
        <circle cx="11.6" cy="12" r="1.1" />
        <ellipse cx="16.5" cy="8.5" rx="2.7" ry="2.3" />
        <circle cx="13.2" cy="4" r="1.1" />
        <circle cx="15.6" cy="2.6" r="1.1" />
        <circle cx="18.4" cy="2.6" r="1.1" />
        <circle cx="20.6" cy="4" r="1.1" />
      </svg>
    );
  }
  if (id === "sleep") {
    // a crescent moon with a small z
    return (
      <svg {...common}>
        <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z" />
        <path d="M14 4h3.5L14 8h3.5" />
      </svg>
    );
  }
  if (id === "hop") {
    // an arc from one ledge to another, with an arrow head
    return (
      <svg {...common}>
        <path d="M3 19h4M17 19h4" />
        <path d="M5 17C6 6 18 6 19 15" />
        <path d="m15.5 12.5 3.5 2.5 2-3.8" />
      </svg>
    );
  }
  // groom: a brush with a handle and bristles
  return (
    <svg {...common}>
      <path d="M4 20 11 13" />
      <path d="M10 8.5 15.5 14M12 6.5l7 7a2.2 2.2 0 0 1 0 3.1l-1 1a2.2 2.2 0 0 1-3.1 0l-7-7Z" />
      <path d="M17 4v2M20 7h-2M19 5l-1 1" />
    </svg>
  );
}

export default function CatWheel({ anchor, pinned, hop = false, onPick, onClose }) {
  const refs = useRef({});
  const list = hop ? [...BASE, HOP] : BASE;
  const items = list.map((it, i) => ({ ...it, angle: ANGLES[list.length][i] }));
  const span = spanOf(items.length);
  const [active, setActive] = useState(null);

  const scale = anchor.scale || 1;
  const ri = 66 * scale; // the hole the cat stands in
  const ro = ri + 56 * scale; // the outer edge of the ring
  const size = ro * 2;
  // Keep the whole wheel inside the window, even with the cat at the edge of the sheet.
  const vw = typeof window === "undefined" ? 1280 : window.innerWidth;
  const margin = ro + 6;
  const cx = Math.min(Math.max(anchor.x, margin), Math.max(margin, vw - margin));
  const cy = Math.max(anchor.y, margin);
  const center = useRef({ x: cx, y: cy, ro });
  center.current = { x: cx, y: cy, ro };

  useEffect(() => {
    // A wheel that was pinned or opened from the keyboard takes focus so the keys work straight away.
    if (pinned) refs.current.run?.focus({ preventScroll: true });
    const close = () => onClose();
    // A wheel opened by resting the mouse on the cat closes when the mouse moves well away from it.
    const away = (e) => {
      if (pinned) return;
      const c = center.current;
      if (Math.hypot(e.clientX - c.x, e.clientY - c.y) > c.ro + 28) onClose();
    };
    // A pinned wheel closes on a press anywhere but on the wheel, the cat or the button that opens it.
    const down = (e) => {
      if (!pinned) return;
      const t = e.target;
      if (t && t.closest && t.closest("[data-cat-wheel],[data-cat-hit],[aria-haspopup='menu']")) return;
      onClose();
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("dragenter", close);
    window.addEventListener("pointermove", away);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("dragenter", close);
      window.removeEventListener("pointermove", away);
    };
  }, [onClose, pinned]);

  // Pinning a wheel that opened by hover (a click on the cat) gives it the keyboard.
  useEffect(() => {
    if (pinned) refs.current.run?.focus({ preventScroll: true });
  }, [pinned]);

  function onKeyDown(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose(true);
      return;
    }
    const here = items.findIndex((it) => refs.current[it.id] === document.activeElement);
    if (e.key === "Enter" || e.key === " ") {
      if (here >= 0) {
        e.preventDefault();
        onPick(items[here].id);
      }
      return;
    }
    let to = items.find((it) => it.key === e.key);
    if (e.key === "Tab") to = items[(Math.max(here, 0) + (e.shiftKey ? items.length - 1 : 1)) % items.length];
    else if (e.key === "Home") to = items[0];
    else if (e.key === "End") to = items[items.length - 1];
    if (to) {
      e.preventDefault();
      refs.current[to.id]?.focus();
    }
  }

  const shown = items.find((it) => it.id === active);
  const mid = (ri + ro) / 2;

  return (
    <div data-cat-wheel className="pointer-events-none fixed inset-0 z-50">
      <div className="cat-wheel absolute" style={{ left: cx - ro, top: cy - ro, width: size, height: size, pointerEvents: "none" }}>
        <svg role="menu" aria-label="Cat actions" viewBox={`0 0 ${size} ${size}`} width={size} height={size} onKeyDown={onKeyDown} className="overflow-visible" style={{ pointerEvents: "none" }}>
          {items.map((it) => (
            <g
              key={it.id}
              ref={(el) => {
                refs.current[it.id] = el;
              }}
              role="menuitem"
              tabIndex={pinned || active === it.id ? 0 : -1}
              aria-label={it.label}
              className="cat-wedge"
              data-on={active === it.id ? "" : undefined}
              style={{ transformOrigin: `${ro}px ${ro}px` }}
              onClick={() => onPick(it.id)}
              onPointerEnter={() => setActive(it.id)}
              onPointerLeave={() => setActive((a) => (a === it.id ? null : a))}
              onFocus={() => setActive(it.id)}
              onBlur={() => setActive((a) => (a === it.id ? null : a))}
            >
              <title>{it.label}</title>
              <path d={wedgePath(it.angle, ri, ro, ro, span)} />
              <Icon id={it.id} x={ro + mid * Math.cos(rad(it.angle))} y={ro + mid * Math.sin(rad(it.angle))} size={28 * Math.max(scale, 0.85)} />
            </g>
          ))}
        </svg>
        {/* the name of the wedge you point at, in the middle of the wheel under the cat: not colour alone */}
        <div
          aria-hidden
          className="pointer-events-none absolute rounded bg-ink px-2.5 py-0.5 text-xs font-semibold text-surface"
          style={{ left: "50%", top: ro + 43 * scale, transform: "translateX(-50%)", opacity: shown ? 1 : 0, transition: "opacity 120ms" }}
        >
          {shown ? shown.label : ""}
        </div>
      </div>
    </div>
  );
}
