/**
 * For a <details>' summary that was pressed to open it: scrolls it into view in the panel that holds it, so
 * that what it shows is not left under the export section. One taller than the panel is
 * lined up by its heading instead, so that the top is what is seen.
 */
export function revealWhenOpened(event) {
  const details = event.currentTarget.parentElement;
  // Pressed while closed, so it is about to open; one that opens by itself at the start is left alone.
  if (details.open) return;
  setTimeout(() => {
    let panel = details.parentElement;
    while (panel && getComputedStyle(panel).overflowY !== "auto") panel = panel.parentElement;
    const tall = panel && details.offsetHeight > panel.clientHeight;
    details.scrollIntoView({ block: tall ? "start" : "nearest", behavior: "smooth" });
  }, 0);
}
