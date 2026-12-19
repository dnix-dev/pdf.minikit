/** Portrait or landscape for some pages. `value` is null when they differ. */
export default function ShapeSelect({ value, disabled, onChange }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      Page shape
      <select
        className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-base disabled:opacity-40 pointer-coarse:min-h-11 lg:text-sm dark:border-stone-700 dark:bg-stone-900"
        value={value ?? "mixed"}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value || undefined)}
      >
        {value === null && (
          <option value="mixed" disabled>
            Mixed
          </option>
        )}
        <option value="">Auto</option>
        <option value="portrait">Portrait</option>
        <option value="landscape">Landscape</option>
      </select>
    </label>
  );
}
