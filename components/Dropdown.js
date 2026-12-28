"use client";

import { createPortal } from "react-dom";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { CheckIcon, ChevronDownIcon } from "./PreviewIcons";

const MENU_MAX = 256;
const ROW = 36;
const HINT_ROW = 52;

/**
 * A drop-down menu that is drawn by the page, not by the browser.
 * `icon`, when given, is all the button shows (the menu still lists the labels).
 * `options` are `{ value, label, disabled?, dot?, hint? }`: `dot` is a colour shown before the label, `hint` a second line under it in the menu. `value` is the chosen one, or one that is not in the list to show
 * `placeholder` (a menu of actions has no chosen item). `className` styles the button that opens it.
 * `face`, when given, is what the button shows before its chevron, in place of the chosen label.
 * `above`, `{ width, inset }`, makes the menu that wide, open upwards, and end `inset` pixels to the right of the button.
 * Keys: arrows, Home, End, Enter or Space to choose, Escape to close, letters to jump.
 */
export default function Dropdown({ value, options, onChange, placeholder = "", disabled = false, className = "", ariaLabel, title, menuClassName = "", icon = null, face = null, above = null }) {
  const id = useId();
  const button = useRef(null);
  const menu = useRef(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState(null);

  const chosen = options.find((option) => option.value === value);
  // Where any option has a dot, the others keep its room, so that the labels line up.
  const dotted = options.some((option) => option.dot);
  const dot = (option) => dotted && <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: option?.dot }} />;
  const enabled = options.map((option, i) => (option.disabled ? -1 : i)).filter((i) => i >= 0);

  function show() {
    if (disabled) return;
    const at = options.findIndex((option) => option.value === value && !option.disabled);
    setActive(at >= 0 ? at : (enabled[0] ?? 0));
    setOpen(true);
  }
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };
  function choose(index) {
    const option = options[index];
    if (!option || option.disabled) return;
    close();
    if (option.value !== value) onChange(option.value);
  }
  function step(by) {
    const at = enabled.indexOf(active);
    setActive(enabled[Math.min(Math.max(at + by, 0), enabled.length - 1)] ?? active);
  }

  // The menu is fixed to the screen, so that no scrolling or clipped panel hides it; it opens upwards near the bottom.
  useLayoutEffect(() => {
    if (!open) return setPlace(null);
    const rect = button.current.getBoundingClientRect();
    const height = Math.min(MENU_MAX, options.reduce((sum, option) => sum + (option.hint ? HINT_ROW : ROW), 8));
    const below = window.innerHeight - rect.bottom;
    const up = above ? true : below < height + 8 && rect.top > below;
    const width = above?.width ?? Math.max(rect.width, 140);
    const left = above ? rect.right + above.inset - width : rect.left;
    setPlace({
      left: Math.max(4, Math.min(left, window.innerWidth - width - 4)),
      width,
      ...(up ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
      maxHeight: Math.max(96, Math.min(MENU_MAX, (up ? rect.top : below) - 12)),
    });
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    const away = (event) => !button.current?.contains(event.target) && !menu.current?.contains(event.target) && close(false);
    const leave = () => close(false);
    // The menu scrolls its own list, which is no reason to close it.
    const scrolled = (event) => !menu.current?.contains(event.target) && close(false);
    document.addEventListener("pointerdown", away, true);
    window.addEventListener("resize", leave);
    window.addEventListener("scroll", scrolled, true);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      window.removeEventListener("resize", leave);
      window.removeEventListener("scroll", scrolled, true);
    };
  }, [open]);

  useEffect(() => {
    if (open) menu.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [open, active, place]);

  function onKeyDown(event) {
    if (disabled) return;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        show();
      }
      return;
    }
    if (event.key === "ArrowDown") step(1);
    else if (event.key === "ArrowUp") step(-1);
    else if (event.key === "Home") setActive(enabled[0] ?? 0);
    else if (event.key === "End") setActive(enabled[enabled.length - 1] ?? 0);
    else if (event.key === "Enter" || event.key === " ") choose(active);
    else if (event.key === "Escape") close();
    else if (event.key === "Tab") return close(false);
    else if (event.key.length === 1) {
      // A letter jumps to the next item that starts with it.
      const letter = event.key.toLowerCase();
      const from = options.map((option, i) => i).filter((i) => !options[i].disabled && String(options[i].label).toLowerCase().startsWith(letter));
      const next = from.find((i) => i > active) ?? from[0];
      if (next !== undefined) setActive(next);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        aria-label={ariaLabel}
        title={title ?? ariaLabel}
        disabled={disabled}
        className={`flex items-center justify-between gap-2 text-left ${className}`}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKeyDown}
      >
        {icon ? (
          <span aria-hidden className="mx-auto flex">{icon}</span>
        ) : face ? (
          <>
            {face}
            <span aria-hidden className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}>
              <ChevronDownIcon size={14} />
            </span>
          </>
        ) : (
          <>
            <span className="flex min-w-0 flex-1 items-center gap-2">
              {dot(chosen)}
              <span className={`min-w-0 truncate ${chosen || dotted ? "" : "text-muted"}`}>{chosen ? chosen.label : placeholder}</span>
            </span>
            <span aria-hidden className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}>
              <ChevronDownIcon size={16} />
            </span>
          </>
        )}
      </button>
      {open && place && createPortal(
        <ul
          ref={menu}
          id={`${id}-list`}
          role="listbox"
          className={`fixed z-[200] overflow-y-auto overscroll-contain rounded border border-control bg-surface py-1 text-sm text-ink shadow-sheet ${menuClassName}`}
          style={place}
          // A press must not take focus from the button, which holds the keys.
          onPointerDown={(event) => event.preventDefault()}
        >
          {options.map((option, i) => (
            <li
              key={option.value}
              id={`${id}-${i}`}
              role="option"
              aria-selected={option.value === value}
              aria-disabled={option.disabled || undefined}
              data-active={i === active}
              className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 pointer-coarse:min-h-11 ${
                i === active ? "bg-tint" : ""
              } ${option.disabled ? "cursor-default opacity-40" : ""} ${option.value === value ? "font-semibold" : ""}`}
              onPointerEnter={() => !option.disabled && setActive(i)}
              onClick={() => choose(i)}
            >
              <span className="flex min-w-0 flex-1 items-center gap-2">
                {dot(option)}
                <span className="min-w-0">
                  <span className="block truncate">{option.label}</span>
                  {option.hint && <span className="block truncate text-xs font-normal text-muted">{option.hint}</span>}
                </span>
              </span>
              {option.value === value && <CheckIcon size={14} />}
            </li>
          ))}
        </ul>,
        // Inside the topmost open dialog, which is above the rest of the page, and out of any label the button is in.
        [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body,
      )}
    </>
  );
}
