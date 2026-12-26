import Dropdown from "./Dropdown";
import { LandscapeIcon, OrientationIcon, PortraitIcon } from "./PreviewIcons";

/**
 * Portrait or landscape for some pages. `value` is null when they differ.
 * `stacked` puts the label above a full-width menu, for the preview's side panel.
 * `compact` is an icon button (the icon shows the orientation) with a menu, named "Orientation", for the page actions. `count` is how many pages it acts on, for its name.
 */
export default function ShapeSelect({ value, disabled, onChange, stacked = false, compact = false, count = 1 }) {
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
        ariaLabel={count > 1 ? "Pages orientation" : "Page orientation"}
        title={count > 1 ? "Pages orientation" : "Page orientation"}
        icon={value === "portrait" ? <PortraitIcon size={18} /> : value === "landscape" ? <LandscapeIcon size={18} /> : <OrientationIcon size={18} />}
        className="h-10 w-11 rounded border border-control bg-surface px-0 text-ink hover:bg-tint disabled:opacity-40 disabled:hover:bg-surface pointer-coarse:h-11"
      />
    );
  }

  if (stacked) {
    return (
      <div className="flex flex-col gap-1.5 text-[13px] text-muted">
        Page orientation
        <Dropdown
          {...props}
          ariaLabel="Page orientation"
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
