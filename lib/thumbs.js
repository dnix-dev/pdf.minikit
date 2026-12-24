/**
 * Dragging an image onto a page thumbnail in the preview's list. The thumbnail under the
 * pointer lights up (see PreviewStrip), and a label follows the pointer, so it is clear that
 * letting go will move the image, and to where.
 */

let label = null;

/** The label that follows the pointer. It goes inside the open dialog, which is above everything else. */
function labelFor(text, event) {
  const host = document.querySelector("dialog[open]") ?? document.body;
  if (!label || label.parentElement !== host) {
    label?.remove();
    label = document.createElement("div");
    label.setAttribute("aria-hidden", "true");
    label.className =
      "pointer-events-none fixed z-[100] whitespace-nowrap rounded border-2 border-white bg-[#5b45b0] px-2.5 py-1.5 text-xs font-semibold text-white shadow-lg";
    host.append(label);
  }
  label.textContent = text;
  label.style.left = `${event.clientX + 14}px`;
  label.style.top = `${event.clientY + 14}px`;
}

function hideLabel() {
  label?.remove();
  label = null;
}

/** The page thumbnail under the pointer, lit while an image is dragged over it; none lights nothing. */
export function lightThumb(event) {
  const under = document.elementFromPoint(event.clientX, event.clientY);
  const over = under?.closest("[data-thumb]") ?? null;
  for (const lit of document.querySelectorAll("[data-thumb][data-over]")) if (lit !== over) lit.removeAttribute("data-over");
  over?.setAttribute("data-over", "");
  // Over the page itself it is an ordinary move, so the label only shows once the pointer has left it.
  if (over) labelFor(`Move to page ${over.dataset.number}`, event);
  else if (!under?.closest("[data-page]")) labelFor("Drop on a page in the list to move it", event);
  else hideLabel();
  return over;
}

/** Puts the lights out, and gives the thumbnail the image was let go over, if any. */
export function clearThumb(event) {
  const over = lightThumb(event);
  over?.removeAttribute("data-over");
  hideLabel();
  return over;
}
