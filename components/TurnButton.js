import { RotateRightIcon } from "./PreviewIcons";

/** Where it sits on the image's box: under it, over it, or inside its foot when the page has no room for either. */
const PLACES = { below: "-bottom-14", above: "-top-14", inside: "bottom-3" };

/** The button on a picked image that turns it a quarter turn clockwise. Its box needs `relative` or `absolute`. */
export default function TurnButton({ label, onTurn, place = "inside" }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`absolute ${PLACES[place]} left-1/2 z-10 flex size-10 -translate-x-1/2 items-center justify-center rounded-full border-2 border-white bg-[var(--on-page)] text-white shadow-sheet`}
      // Keeps a press here from starting a drag, or letting go of the image.
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onTurn();
      }}
    >
      <RotateRightIcon size={18} />
    </button>
  );
}
