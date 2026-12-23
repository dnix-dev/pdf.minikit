/** Portrait or landscape for some pages. `value` is null when they differ. */
export default function ShapeSelect({ value, disabled, onChange }) {
  return (
    <label className="flex h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-control pl-2.5 text-xs font-medium pointer-coarse:min-h-11">
      Orientation:
      <select
        className="h-full rounded-r-lg bg-transparent pr-1 text-base text-ink disabled:opacity-40 lg:text-xs"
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
