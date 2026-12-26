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
export const ChevronUpIcon = make(<path d="m6 15 6-6 6 6" />);
export const ChevronDownIcon = make(<path d="m6 9 6 6 6-6" />);
export const ChevronLeftIcon = make(<path d="m15 6-6 6 6 6" />);
export const ChevronRightIcon = make(<path d="m9 6 6 6-6 6" />);
export const CheckIcon = make(<path d="m5 12.5 4.5 4.5L19 7.5" />);
export const TrashIcon = make(
  <>
    <path d="M4 7h16" />
    <path d="M9 7V4h6v3" />
    <path d="m6 7 1 13h10l1-13" />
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

export const CloseIcon = make(<path d="M6 6l12 12M18 6 6 18" />);

// A cat's face, for the cat menu.
export const CatIcon = make(
  <>
    <path d="M5.2 8.4 4.4 3.5l4.3 2.4a8 8 0 0 1 6.6 0l4.3-2.4-.8 4.9a7.4 7.4 0 0 1 .9 3.6c0 4.2-3.5 7-8 7s-8-2.8-8-7a7.4 7.4 0 0 1 .9-3.6Z" />
    <path d="M9 12.2v.4M15 12.2v.4M10.6 15.2h2.8" />
  </>,
);

// A snowflake: the cat hibernating.
export const SnowflakeIcon = make(<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.6 4.6 12 6.6l2.4-2M9.6 19.4l2.4-2 2.4 2" />);
