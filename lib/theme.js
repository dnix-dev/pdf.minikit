const KEY = "theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";
const BAR_COLOURS = { light: "#fafaf9", dark: "#0c0a09" };

/** The saved choice: "light", "dark" or "system". */
export function storedTheme() {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

export function saveTheme(theme) {
  try {
    if (theme === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    // Storage can be blocked. The choice then lasts until the page is closed.
  }
}

export function applyTheme(theme) {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia(DARK_QUERY).matches);
  document.documentElement.classList.toggle("dark", dark);
  // The browser's own bar follows the page.
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.content = BAR_COLOURS[dark ? "dark" : "light"];
  }
}

// Runs in <head> before the first paint, so the wrong theme never flashes.
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${KEY}")}catch(e){}
document.documentElement.classList.toggle("dark",t==="dark"||(t!=="light"&&matchMedia("${DARK_QUERY}").matches))`;
