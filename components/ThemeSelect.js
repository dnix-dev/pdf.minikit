"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { applyTheme, saveTheme, storedTheme } from "@/lib/theme";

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
    <label className="flex items-center gap-2 text-sm">
      Theme
      <select
        className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-base pointer-coarse:min-h-11 lg:text-sm dark:border-stone-700 dark:bg-stone-900"
        value={theme}
        onChange={(event) => {
          const next = event.target.value;
          setTheme(next);
          saveTheme(next);
          applyTheme(next);
        }}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
