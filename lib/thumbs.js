/**
 * Dragging an image onto a page thumbnail in the preview's list. The thumbnail under the
 * pointer lights up (see PreviewStrip), and a label follows the pointer, so it is clear that
 * letting go will move the image, and to where.
 */

let label = null;
let ghost = null;
const GHOST = 150;

/** A faded copy of the image under the pointer, as large as fits in a small square. */
function ghostFor(source, event) {
  const host = document.querySelector("dialog[open]") ?? document.body;
  if (!ghost || ghost.parentElement !== host) {
    ghost?.remove();
    ghost = document.createElement("img");
    ghost.alt = "";
    ghost.setAttribute("aria-hidden", "true");
    ghost.draggable = false;
    ghost.className = "pointer-events-none fixed z-[99] max-w-none rounded-sm opacity-80 shadow-lg ring-2 ring-[color:var(--on-page)]";
    host.append(ghost);
  }
  if (ghost.src !== source.src) ghost.src = source.src;
  const scale = Math.min(1, GHOST / Math.max(source.width, source.height));
  const [width, height] = [source.width * scale, source.height * scale];
  Object.assign(ghost.style, {
    width: `${width}px`,
    height: `${height}px`,
    left: `${event.clientX - width / 2}px`,
    top: `${event.clientY - height / 2}px`,
    transform: `rotate(${source.angle ?? 0}deg)`,
  });
}

/** The label that follows the pointer. It goes inside the open dialog, which is above everything else. */
function labelFor(text, event) {
  const host = document.querySelector("dialog[open]") ?? document.body;
  if (!label || label.parentElement !== host) {
    label?.remove();
    label = document.createElement("div");
    label.setAttribute("aria-hidden", "true");
    label.className =
      "pointer-events-none fixed z-[100] whitespace-nowrap rounded border-2 border-white bg-[var(--on-page)] px-2.5 py-1.5 text-xs font-semibold text-white shadow-lg";
    host.append(label);
  }
  label.textContent = text;
  label.style.left = `${event.clientX + 14}px`;
  label.style.top = `${event.clientY + 14}px`;
}

function hideLabel() {
  label?.remove();
  label = null;
  ghost?.remove();
  ghost = null;
}

/** The page thumbnail under the pointer, lit while an image is dragged over it; none lights nothing. */
export function lightThumb(event, source) {
  const under = document.elementFromPoint(event.clientX, event.clientY);
  const over = under?.closest("[data-thumb]") ?? null;
  for (const lit of document.querySelectorAll("[data-thumb][data-over]")) if (lit !== over) lit.removeAttribute("data-over");
  over?.setAttribute("data-over", "");
  // Over the page itself it is an ordinary move, so the label only shows once the pointer has left it.
  if (over || !under?.closest("[data-page]")) {
    if (source) ghostFor(source, event);
    labelFor(over ? `Move to page ${over.dataset.number}` : "Drop on a page in the list to move it", event);
  } else hideLabel();
  return over;
}

/** Puts the lights out, and gives the thumbnail the image was let go over, if any. */
export function clearThumb(event) {
  const over = lightThumb(event);
  over?.removeAttribute("data-over");
  hideLabel();
  return over;
}
