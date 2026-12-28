"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MonitorIcon, MoonIcon, SunIcon } from "./PreviewIcons";
import { applyTheme, saveTheme, storedTheme } from "@/lib/theme";

const CHOICES = [
  { value: "system", label: "System theme", Icon: MonitorIcon },
  { value: "light", label: "Light theme", Icon: SunIcon },
  { value: "dark", label: "Dark theme", Icon: MoonIcon },
];

export default function ThemeSelect() {
  const [theme, setTheme] = useState("system");
  const group = useRef(null);

  // The server cannot know the saved choice. This also restores the class that
  // React's development remount removes from <html>.
  useLayoutEffect(() => {
    const saved = storedTheme();
    setTheme(saved);
    applyTheme(saved);
  }, []);

  // "System" keeps following the device while the page is open.
  useEffect(() => {
    if (theme !== "system") return;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => applyTheme("system");
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [theme]);

  const choose = (value) => {
    setTheme(value);
    saveTheme(value);
    applyTheme(value);
  };

  // A radio group moves with the arrow keys, and only the chosen button is a tab stop.
  const onKeyDown = (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const at = CHOICES.findIndex((item) => item.value === theme);
    const next = CHOICES[(at + step + CHOICES.length) % CHOICES.length].value;
    choose(next);
    group.current?.querySelector(`[data-theme-choice="${next}"]`)?.focus();
  };

  const at = CHOICES.findIndex((item) => item.value === theme);
  const current = CHOICES[at];

  // The three round buttons of the header pill, beside the accent button (see Workspace).
  // On a phone there is one, which goes round System, Light and Dark.
  return (
    <>
    <button
      type="button"
      aria-label={`${current.label}. Change theme`}
      className="hidden size-10 shrink-0 items-center justify-center rounded-full phone:-mx-1 phone:flex"
      onClick={() => choose(CHOICES[(at + 1) % CHOICES.length].value)}
    >
      <current.Icon size={16} />
    </button>
    <div ref={group} role="radiogroup" aria-label="Theme" onKeyDown={onKeyDown} className="flex shrink-0 items-center phone:hidden">
      {CHOICES.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          aria-label={label}
          title={label}
          tabIndex={theme === value ? 0 : -1}
          data-theme-choice={value}
          className={`flex size-8 items-center justify-center rounded-full pointer-coarse:min-[900px]:size-11 ${theme === value ? "" : "text-muted hover:bg-[color-mix(in_oklab,var(--accent)_6%,transparent)]"}`}
          onClick={() => choose(value)}
        >
          <Icon size={16} />
        </button>
      ))}
    </div>
    </>
  );
}
