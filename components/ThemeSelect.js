"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { MonitorIcon, MoonIcon, SunIcon } from "./PreviewIcons";
import { applyTheme, saveTheme, storedTheme } from "@/lib/theme";

const CHOICES = [
  { value: "system", label: "System theme", Icon: MonitorIcon },
  { value: "light", label: "Light theme", Icon: SunIcon },
  { value: "dark", label: "Dark theme", Icon: MoonIcon },
];

export default function ThemeSelect() {
  const [theme, setTheme] = useState("system");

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

  return (
    <div role="radiogroup" aria-label="Theme" className="relative z-20 flex h-7 shrink-0 items-stretch divide-x divide-line overflow-hidden rounded-md border border-control bg-page pointer-coarse:h-11">
      {CHOICES.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          aria-label={label}
          title={label}
          className={`flex w-7 items-center justify-center pointer-coarse:w-11 ${theme === value ? "bg-accent text-on-accent" : "bg-page text-muted hover:bg-tint hover:text-ink"}`}
          onClick={() => {
            setTheme(value);
            saveTheme(value);
            applyTheme(value);
          }}
        >
          <Icon size={14} />
        </button>
      ))}
    </div>
  );
}
