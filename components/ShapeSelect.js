import Dropdown from "./Dropdown";

/**
 * Portrait or landscape for some pages. `value` is null when they differ.
 * `stacked` puts the label above a full-width menu, for the preview's side panel.
 * `compact` is a bordered menu named "Orientation" for screen readers only, for the page actions.
 */
export default function ShapeSelect({ value, disabled, onChange, stacked = false, compact = false }) {
  const options = [
    ...(value === null ? [{ value: "mixed", label: "Mixed", disabled: true }] : []),
    { value: "", label: "Auto" },
    { value: "portrait", label: "Portrait" },
    { value: "landscape", label: "Landscape" },
  ];
  const props = { value: value ?? "mixed", options, disabled, onChange: (next) => onChange(next || undefined) };

  if (compact) {
    return (
      <Dropdown
        {...props}
        ariaLabel="Orientation"
        title="Orientation"
        className="h-10 w-36 rounded border border-control bg-surface px-3 text-base text-ink disabled:opacity-40 lg:text-sm pointer-coarse:h-11"
      />
    );
  }

  if (stacked) {
    return (
      <div className="flex flex-col gap-1.5 text-[13px] text-muted">
        Orientation
        <Dropdown
          {...props}
          ariaLabel="Orientation"
          className="h-10 w-full rounded border border-control bg-surface px-3 text-base text-ink disabled:opacity-40 lg:text-sm pointer-coarse:h-11"
        />
      </div>
    );
  }

  return (
    <div className="flex h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-control pl-2.5 text-xs font-medium pointer-coarse:min-h-11">
      Orientation:
      <Dropdown {...props} ariaLabel="Orientation" className="h-full gap-1 rounded-r-lg bg-transparent pr-2 text-base text-ink disabled:opacity-40 lg:text-xs" />
    </div>
  );
}
