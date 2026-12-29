// Small line icons for the preview. They take their colour from the text, and are hidden from
// screen readers: every button that holds one has its own name.
const base = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
  focusable: false,
};

const make = (paths) =>
  function Icon({ size = 18 }) {
    return (
      <svg {...base} width={size} height={size}>
        {paths}
      </svg>
    );
  };

export const UndoIcon = make(
  <>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </>,
);
export const RedoIcon = make(
  <>
    <path d="m15 14 5-5-5-5" />
    <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
  </>,
);
export const RotateLeftIcon = make(
  <>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </>,
);
export const RotateRightIcon = make(
  <>
    <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
    <path d="M21 3v5h-5" />
  </>,
);
export const FileIcon = make(<path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7zM14 3v4h4" />);

export const FileInfoIcon = make(
  <>
    <path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" />
    <path d="M14 3v5h5M12 17v-4M12 10h.01" />
  </>,
);
export const ChevronUpIcon = make(<path d="m6 15 6-6 6 6" />);
export const ChevronDownIcon = make(<path d="m6 9 6 6 6-6" />);
export const ChevronLeftIcon = make(<path d="m15 6-6 6 6 6" />);
export const ChevronRightIcon = make(<path d="m9 6 6 6-6 6" />);
export const RulerIcon = make(
  <>
    <rect x="2" y="8" width="20" height="8" rx="1.5" />
    <path d="M6 8v3M10 8v4M14 8v3M18 8v4" />
  </>,
);
export const MinusIcon = make(<path d="M5 12h14" />);
export const PlusIcon = make(<path d="M12 5v14M5 12h14" />);
export const CheckIcon = make(<path d="m5 12.5 4.5 4.5L19 7.5" />);
export const TrashIcon = make(
  <>
    <path d="M4 7h16" />
    <path d="M9 7V4h6v3" />
    <path d="m6 7 1 13h10l1-13" />
  </>,
);

export const EyeIcon = make(
  <>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="3" />
  </>,
);
export const FilePlusIcon = make(
  <>
    <path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" />
    <path d="M14 3v5h5M12 11.5v6M9 14.5h6" />
  </>,
);
export const SearchIcon = make(
  <>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-4-4" />
  </>,
);
export const HashIcon = make(<path d="M5 9h15M4 15h15M10 4 8 20M16 4l-2 16" />);
export const LayoutIcon = make(
  <>
    <rect x="4" y="8" width="12" height="12" rx="1.5" />
    <path d="M8 8V5.5A1.5 1.5 0 0 1 9.5 4h9A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H16" />
  </>,
);
export const SunIcon = make(
  <>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
  </>,
);
export const MoonIcon = make(<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />);
export const MonitorIcon = make(
  <>
    <rect x="3" y="4" width="18" height="12" rx="2" />
    <path d="M8 20h8M12 16v4" />
  </>,
);

export const PauseIcon = make(
  <>
    <rect x="6" y="5" width="4" height="14" rx="1" />
    <rect x="14" y="5" width="4" height="14" rx="1" />
  </>,
);

export const PlayIcon = make(<path d="M7 4.5v15l12-7.5Z" />);

export const ImagePlusIcon = make(
  <>
    <path d="M21 12v6a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h7" />
    <path d="M16 5h6M19 2v6" />
    <circle cx="9" cy="9" r="1.6" />
    <path d="m21 16-4.5-4.5L6 21" />
  </>,
);

export const OrientationIcon = make(
  <>
    <rect x="3" y="7" width="14" height="10" rx="1.5" />
    <rect x="9" y="3" width="10" height="14" rx="1.5" />
  </>,
);
export const PortraitIcon = make(<rect x="6" y="3" width="12" height="18" rx="2" />);
export const LandscapeIcon = make(<rect x="3" y="6" width="18" height="12" rx="2" />);
export const ArrowRightIcon = make(<path d="M5 12h13M13 6l6 6-6 6" />);

export const ImageMoveIcon = make(
  <>
    <rect x="3" y="4" width="13" height="13" rx="2" />
    <circle cx="8" cy="9" r="1.3" />
    <path d="m3 14 4-4 4 4 2-2 3 3" />
    <path d="M14 21h7M18 18l3 3-3 3" />
  </>,
);

export const MoveIntoIcon = make(
  <>
    <path d="M15 3h4a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-4" />
    <path d="m10 17 5-5-5-5M15 12H3" />
  </>,
);

export const FlipAcrossIcon = make(
  <>
    <path d="M12 3v18" />
    <path d="M8 7 3 12l5 5zM16 7l5 5-5 5z" />
  </>,
);
export const FlipDownIcon = make(
  <>
    <path d="M3 12h18" />
    <path d="M7 8l5-5 5 5zM7 16l5 5 5-5z" />
  </>,
);

export const ToFrontIcon = make(
  <>
    <path d="M15 4H5a1 1 0 0 0-1 1v10" />
    <rect x="9" y="9" width="11" height="11" rx="2" fill="currentColor" />
  </>,
);
export const ToBackIcon = make(
  <>
    <rect x="4" y="4" width="11" height="11" rx="2" />
    <path d="M20 9v10a1 1 0 0 1-1 1H9" />
  </>,
);

export const CloseIcon = make(<path d="M6 6l12 12M18 6 6 18" />);

// A cat's face, for the cat menu: pointed ears, eyes, nose, mouth and whiskers. `state` is how the cat is: "awake" (and "paused") has open eyes, "hibernating" closed ones,
// and "removed" a dashed outline with no face, as if it were not there.
const HEAD = "M3.6 10.4 3 3.4l5.2 3.1a10 10 0 0 1 7.6 0L21 3.4l-.6 7a8.2 8.2 0 0 1 1.1 4.1c0 3.9-4 6.4-9.5 6.4S2.5 18.4 2.5 14.5c0-1.5.4-2.9 1.1-4.1Z";
export function CatIcon({ size = 18, state = "awake" }) {
  const gone = state === "removed", asleep = state === "hibernating";
  return (
    <svg {...base} width={size} height={size} strokeWidth={1.7}>
      <path d={HEAD} strokeDasharray={gone ? "2.2 2.4" : undefined} />
      {!gone && (
        <>
          {asleep ? <path d="M6.6 12.6q1.5 1.3 3 0M14.4 12.6q1.5 1.3 3 0" /> : <path d="M8.2 12.4v1M15.8 12.4v1" strokeWidth={2.6} />}
          <path d="M10.9 15.4h2.2l-1.1 1.2Z" fill="currentColor" strokeWidth={1} />
          <path d="M12 16.6v.9M12 17.5c-.7.7-1.5.8-2.2.4M12 17.5c.7.7 1.5.8 2.2.4" strokeWidth={1.4} />
          <path d="M1.6 14.2l3.4.5M1.8 17.4l3.2-.9M22.4 14.2l-3.4.5M22.2 17.4l-3.2-.9" strokeWidth={1.2} />
        </>
      )}
    </svg>
  );
}

// A snowflake: the cat hibernating.
export const SnowflakeIcon = make(<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.6 4.6 12 6.6l2.4-2M9.6 19.4l2.4-2 2.4 2" />);

// Four corners pointing out: show the page full screen.
export const FullscreenIcon = make(<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />);
// Four corners pointing in: leave full screen.
// An eye with a slash through it: hide the buttons and the facts.
export const HideUiIcon = make(
  <>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="2.8" />
    <path d="M4 20 20 4" />
  </>,
);
export const ExitFullscreenIcon = make(<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />);
