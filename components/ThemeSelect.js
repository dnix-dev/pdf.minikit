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
    <select
      aria-label="Theme"
      className="h-9 rounded-lg border border-control bg-transparent px-2 text-base font-medium text-ink pointer-coarse:min-h-11 lg:text-sm"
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
  );
}
