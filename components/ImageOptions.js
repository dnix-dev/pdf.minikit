const FIELDS = [
  ["size", "Page size", { a4: "A4", letter: "Letter", original: "Original image size" }],
  ["orientation", "Orientation", { auto: "Match the image", portrait: "Portrait", landscape: "Landscape" }],
  ["position", "Vertical position", { top: "Top", center: "Middle", bottom: "Bottom" }],
  ["align", "Horizontal position", { left: "Left", center: "Center", right: "Right" }],
  ["margin", "Margin", { none: "None", small: "Small", medium: "Medium" }],
  ["quality", "Image quality", { best: "Best (largest file)", balanced: "Balanced", small: "Smallest file" }],
];

const MODES = {
  keep: "Each keeps its own size",
  match: "Images follow the PDF pages",
  all: "Convert all pages to one size",
};

const select =
  "mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base disabled:opacity-40 lg:text-sm dark:border-stone-700 dark:bg-stone-900";

/** Page size settings, and how image pages are encoded. */
export default function ImageOptions({ options, hasImages, hasPdf, disabled, onChange }) {
  const all = options.pages === "all";
  // Images that follow PDF pages take their size and shape from them.
  const following = options.pages === "match" && hasPdf;

  /** The choices that make sense for a setting, or null to hide it. */
  function choicesFor(key, choices) {
    if (key === "quality" || key === "position" || key === "align") return hasImages ? choices : null;
    if (key === "margin") return choices;
    if (!all) return hasImages && !following ? choices : null;
    const { original, auto, ...fixed } = choices;
    return fixed;
  }

  return (
    <section className="space-y-2">
      <h2 className="font-medium">Page layout</h2>
      <label className="block text-sm">
        Page sizes
        <select
          className={select}
          value={options.pages}
          disabled={disabled}
          onChange={(event) => onChange({ ...options, pages: event.target.value })}
        >
          {Object.entries(MODES).map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
      </label>
      {FIELDS.map(([key, label, every]) => {
        const choices = choicesFor(key, every);
        if (!choices) return null;
        const value = options[key] in choices ? options[key] : Object.keys(choices)[0];
        return (
          <label key={key} className="block text-sm">
            {label}
            <select
              className={select}
              value={value}
              disabled={disabled || (key === "orientation" && options.size === "original" && !all)}
              onChange={(event) => onChange({ ...options, [key]: event.target.value })}
            >
              {Object.entries(choices).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </label>
        );
      })}
      {following && hasImages && (
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Images copy the white border of the PDF page before them. Margin adds to both.
        </p>
      )}
    </section>
  );
}
