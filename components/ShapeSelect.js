import { ChevronDownIcon } from "./PreviewIcons";

/**
 * Portrait or landscape for some pages. `value` is null when they differ.
 * `stacked` puts the label above a full-width menu, for the preview's side panel.
 * `compact` is a bordered menu named "Orientation" for screen readers only, for the page actions.
 */
export default function ShapeSelect({ value, disabled, onChange, stacked = false, compact = false }) {
  const options = (
    <>
      {value === null && (
        <option value="mixed" disabled>
          Mixed
        </option>
      )}
      <option value="">Auto</option>
      <option value="portrait">Portrait</option>
      <option value="landscape">Landscape</option>
    </>
  );

  if (compact) {
    return (
      <span className="relative inline-block">
        <select
          aria-label="Orientation"
          title="Orientation"
          className="h-10 w-36 appearance-none rounded border border-control bg-surface pl-3 pr-9 text-base text-ink disabled:opacity-40 lg:text-sm pointer-coarse:h-11"
          value={value ?? "mixed"}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value || undefined)}
        >
          {options}
        </select>
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink">
          <ChevronDownIcon size={16} />
        </span>
      </span>
    );
  }

  if (stacked) {
    return (
      <label className="flex flex-col gap-1.5 text-[13px] text-muted">
        Orientation
        <span className="relative block">
          <select
            className="h-10 w-full appearance-none rounded border border-control bg-surface pl-3 pr-9 text-base text-ink disabled:opacity-40 lg:text-sm pointer-coarse:h-11"
            value={value ?? "mixed"}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value || undefined)}
          >
            {options}
          </select>
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink">
            <ChevronDownIcon size={16} />
          </span>
        </span>
      </label>
    );
  }

  return (
    <label className="flex h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-control pl-2.5 text-xs font-medium pointer-coarse:min-h-11">
      Orientation:
      <select
        className="h-full rounded-r-lg bg-transparent pr-1 text-base text-ink disabled:opacity-40 lg:text-xs"
        value={value ?? "mixed"}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value || undefined)}
      >
        {options}
      </select>
    </label>
  );
}
