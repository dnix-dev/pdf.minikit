import { Fragment } from "react";
import { convertMargin, MARGIN_UNITS, marginNumber } from "@/lib/layout";

const FIELDS = [
  ["size", "Page size", { a4: "A4", letter: "Letter", original: "Original image size" }],
  ["orientation", "Orientation", { auto: "Match the image", portrait: "Portrait", landscape: "Landscape" }],
  ["perPage", "Images per page", { 1: "1", 2: "2", 4: "4", 6: "6" }],
  ["position", "Vertical position", { top: "Top", center: "Middle", bottom: "Bottom" }],
  ["align", "Horizontal position", { left: "Left", center: "Center", right: "Right" }],
  ["margin", "Margin", { none: "None", small: "Small (6 mm / 0.25 in)", medium: "Medium (13 mm / 0.5 in)", normal: "Normal (25 mm / 1 in)", custom: "Custom" }],
  ["quality", "Image quality", { best: "Best (largest file)", balanced: "Balanced", small: "Smallest file" }],
];

const MODES = {
  keep: "Each keeps its own size",
  match: "Images follow the PDF pages",
  all: "Convert all pages to one size",
};

const select =
  "mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base disabled:opacity-40 lg:text-sm dark:border-stone-700 dark:bg-stone-900";

/** The number and unit under Margin, for a margin of the user's own. */
function CustomMargin({ value, unit, disabled, onChange }) {
  const { max, decimals } = MARGIN_UNITS[unit];
  const other = unit === "mm" ? "in" : "mm";
  return (
    <div className="block text-sm">
      <div className="flex gap-2">
        <label className="min-w-0 flex-1">
          Custom margin
          <input
            type="number"
            inputMode="decimal"
            min="0"
            max={max}
            step={decimals === 1 ? 1 : 0.05}
            className={select}
            value={value}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value, unit)}
            // Show the number that is actually used once typing is done.
            onBlur={() => onChange(marginNumber(value, unit), unit)}
          />
        </label>
        <label>
          Unit
          <select
            className={select}
            value={unit}
            disabled={disabled}
            // The number stays as typed; the unit says what it means.
            onChange={(event) => onChange(marginNumber(value, event.target.value), event.target.value)}
          >
            <option value="mm">mm</option>
            <option value="in">inches</option>
          </select>
        </label>
      </div>
      <p className="mt-1 text-stone-600 dark:text-stone-400">
        About {convertMargin(value, unit, other)} {other}. Up to {max} {unit}.
      </p>
    </div>
  );
}

/** Page size settings, and how image pages are encoded. */
export default function ImageOptions({ options, hasImages, hasPdf, pdfMargin, disabled, onChange }) {
  const all = options.pages === "all";
  // Images that follow PDF pages take their size and shape from them.
  const following = options.pages === "match" && hasPdf;

  const shared = options.perPage > 1;
  // Following needs both kinds of file. Until then "match" behaves like keeping, so it
  // stands in for it, and images still follow once both are added.
  const mixed = hasImages && hasPdf;
  const modes = mixed ? MODES : { match: MODES.keep, all: MODES.all };
  const mode = mixed || options.pages === "all" ? options.pages : "match";

  /** The choices that make sense for a setting, or null to hide it. */
  function choicesFor(key, choices) {
    if (["quality", "perPage", "position", "align"].includes(key)) return hasImages ? choices : null;
    if (key === "margin") {
      if (!pdfMargin) return choices;
      const [sides, ends] = pdfMargin.map((points) => Math.round((points * 25.4) / 72));
      const size = sides === ends ? `${sides} mm` : `${sides} × ${ends} mm`;
      const { none, ...rest } = choices;
      return { none, pdf: `Same as my PDF (${size})`, ...rest };
    }
    if (!all && (!hasImages || following)) return null;
    // Shared and converted pages all have one shape, so it cannot depend on an image.
    if (!all && !shared) return choices;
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
          value={mode}
          disabled={disabled}
          onChange={(event) => onChange({ ...options, pages: event.target.value })}
        >
          {Object.entries(modes).map(([value, text]) => (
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
          <Fragment key={key}>
            <label className="block text-sm">
              {label}
              <select
                className={select}
                value={value}
                disabled={disabled || (key === "orientation" && options.size === "original" && !all && !shared)}
                onChange={(event) => onChange({ ...options, [key]: event.target.value })}
              >
                {Object.entries(choices).map(([value, text]) => (
                  <option key={value} value={value}>
                    {text}
                  </option>
                ))}
              </select>
            </label>
            {key === "margin" && hasPdf && (
            <p className="text-sm text-stone-600 dark:text-stone-400">
              {value === "pdf"
                ? "Image pages copy your PDF’s margin. PDF pages stay as they are."
                : "Adds space around what’s already on the page."}
            </p>
          )}
          {key === "margin" && value === "custom" && (
              <CustomMargin
                value={options.customMargin}
                unit={options.marginUnit}
                disabled={disabled}
                onChange={(customMargin, marginUnit) => onChange({ ...options, customMargin, marginUnit })}
              />
            )}
          </Fragment>
        );
      })}
      {following && hasImages && (
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Each image page takes its size from the PDF page before it.
        </p>
      )}
    </section>
  );
}
