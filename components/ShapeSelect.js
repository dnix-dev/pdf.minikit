import { useRef } from "react";
import Dropdown from "./Dropdown";
import { LandscapeIcon, OrientationIcon, PortraitIcon } from "./PreviewIcons";

/**
 * Portrait or landscape for some pages. `value` is null when they differ.
 * `stacked` is a segmented control (a radio group) under its label, for the preview's side panel.
 * `compact` is an icon button (the icon shows the orientation) with a menu, named "Orientation", for the page actions. `count` is how many pages it acts on, for its name.
 */
export default function ShapeSelect({ value, disabled, onChange, stacked = false, compact = false, count = 1, labelled = false }) {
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

  if (stacked) return <Segmented value={value} disabled={disabled} onChange={props.onChange} labelled={labelled} />;

  return (
    <div className="flex h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-control pl-2.5 text-xs font-medium pointer-coarse:min-h-11">
      Orientation:
      <Dropdown {...props} ariaLabel="Orientation" className="h-full gap-1 rounded-r-lg bg-transparent pr-2 text-base text-ink disabled:opacity-40 lg:text-xs" />
    </div>
  );
}

// Icons, because the words do not fit three to a row; each has its name as a tooltip and for screen readers.
const SEGMENTS = [
  { value: "", label: "Auto", Icon: OrientationIcon },
  { value: "portrait", label: "Portrait", Icon: PortraitIcon },
  { value: "landscape", label: "Landscape", Icon: LandscapeIcon },
];

/** The three shapes side by side. The arrow keys move between them and pick the one they land on. */
function Segmented({ value, disabled, onChange, labelled }) {
  const refs = useRef([]);
  // `value` is null when the pages differ: none is picked, and the first is where Tab lands.
  const picked = value === null ? -1 : Math.max(0, SEGMENTS.findIndex((segment) => segment.value === value));

  function onKeyDown(event) {
    const last = SEGMENTS.length - 1;
    const from = picked < 0 ? 0 : picked;
    const next = {
      ArrowRight: from === last ? 0 : from + 1,
      ArrowDown: from === last ? 0 : from + 1,
      ArrowLeft: from === 0 ? last : from - 1,
      ArrowUp: from === 0 ? last : from - 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    // The preview turns the arrows into page changes; here they only move between the shapes.
    event.stopPropagation();
    refs.current[next]?.focus();
    onChange(SEGMENTS[next].value);
  }

  return (
    <div className="flex flex-col gap-1.5 text-[13px] text-muted">
      <span id="shape-label">Page orientation</span>
      <div role="radiogroup" aria-labelledby="shape-label" onKeyDown={onKeyDown} className="grid grid-cols-3 gap-1 rounded-lg bg-tint p-1">
        {SEGMENTS.map((segment, index) => {
          const on = index === picked;
          return (
            <button
              key={segment.label}
              ref={(element) => (refs.current[index] = element)}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on || (picked < 0 && index === 0) ? 0 : -1}
              disabled={disabled}
              aria-label={segment.label}
              // With the word showing, there is nothing for a tooltip to add.
              title={labelled ? undefined : segment.label}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-md px-1 text-xs font-medium transition-colors duration-150 disabled:opacity-40 pointer-coarse:h-11 ${
                on ? "bg-surface text-ink shadow-[0_1px_3px_rgba(0,0,0,0.16)]" : "text-ink/75 hover:text-ink"
              }`}
              onClick={() => onChange(segment.value)}
            >
              <segment.Icon size={18} />
              {labelled && segment.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
