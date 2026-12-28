/** What to tell the user after a change made in the preview. */

const differs = (a, b) => Math.abs(a - b) > 0.01;

export function placeNotice(before, after) {
  if (!after) return "Position reset";
  const resized = ["scale", "stretch"].some((key) => differs(after[key] ?? 1, before?.[key] ?? 1));
  return resized ? "Image resized" : "Image moved";
}

export function stampNotice(before, after) {
  if (after.length !== before.length) return after.length > before.length ? "Image added" : "Image removed";
  if (after.some((stamp, i) => stamp.turn !== before[i].turn)) return "Image rotated";
  const resized = after.some((stamp, i) => differs(stamp.width, before[i].width) || differs(stamp.height, before[i].height));
  return resized ? "Image resized" : "Image moved";
}
