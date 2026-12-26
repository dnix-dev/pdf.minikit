const KEY = "scheme";

/** The colour schemes: the default ink, and seven accent colours. */
export const SCHEMES = [
  { value: "ink", label: "Ink" },
  { value: "blue", label: "Blue" },
  { value: "purple", label: "Purple" },
  { value: "orange", label: "Orange" },
  { value: "pink", label: "Pink" },
  { value: "maroon", label: "Maroon" },
  { value: "teal", label: "Teal" },
  { value: "graphite", label: "Graphite" },
];

const KNOWN = SCHEMES.map((scheme) => scheme.value);

/** The saved choice, or "ink". */
export function storedScheme() {
  try {
    const value = localStorage.getItem(KEY);
    return KNOWN.includes(value) ? value : "ink";
  } catch {
    return "ink";
  }
}

export function saveScheme(scheme) {
  try {
    if (scheme === "ink") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, scheme);
  } catch {
    // Storage can be blocked. The choice then lasts until the page is closed.
  }
}

/** Ink is the plain page, so it carries no attribute. */
export function applyScheme(scheme) {
  const root = document.documentElement;
  if (scheme === "ink") root.removeAttribute("data-scheme");
  else root.setAttribute("data-scheme", scheme);
}

// Runs in <head> before the first paint, with the theme script, so the colours never flash.
export const SCHEME_SCRIPT = `try{var s=localStorage.getItem("${KEY}");if(${JSON.stringify(KNOWN.filter((value) => value !== "ink"))}.indexOf(s)>-1)document.documentElement.setAttribute("data-scheme",s)}catch(e){}`;
