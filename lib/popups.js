// Only one popup is open at a time: the notes in the page's foot, the cat menu and the accent panel. A popup that opens
// says so (with itself as the owner), and the others that are open close.
const OPENED = "popup-open";

/** Called by a popup as it opens: `owner` is its element. */
export function announcePopup(owner) {
  window.dispatchEvent(new CustomEvent(OPENED, { detail: owner }));
}

/** Calls `close` when some other popup than `owner` opens. Returns what removes it. */
export function closeWhenOtherOpens(owner, close) {
  const heard = (event) => {
    if (event.detail !== owner) close();
  };
  window.addEventListener(OPENED, heard);
  return () => window.removeEventListener(OPENED, heard);
}
