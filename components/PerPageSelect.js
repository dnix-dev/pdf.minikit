/** How many images one page holds. An empty value follows the side panel. */
export default function PerPageSelect({ label, value, disabled, onChange, className = "" }) {
  return (
    <select
      aria-label={label}
      title={label}
      className={`rounded-lg border border-stone-300 bg-white px-1 py-1 text-base disabled:opacity-40 pointer-coarse:min-h-11 lg:text-xs dark:border-stone-700 dark:bg-stone-900 ${className}`}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value || undefined)}
    >
      <option value="">Default</option>
      {[1, 2, 4, 6].map((count) => (
        <option key={count} value={count}>
          {count} up
        </option>
      ))}
    </select>
  );
}
