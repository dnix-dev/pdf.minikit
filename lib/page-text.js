/**
 * Page numbers and a watermark, written on every page of an export. The preview and the export both place them from
 * here, so that what is seen is what is saved. Neither is kept in the browser: a watermark can name a person.
 */

// `image` is null, or `{ file, url, width, height }`. `imageSize` is the share of the page it may fill and
// `imageOpacity` how solid it is, both in percent.
// `lastNumbers` is where numbers go when they are switched back on.
export const NO_PAGE_TEXT = { numbers: "none", lastNumbers: "bottom-right", ofTotal: false, watermark: "", image: null, imageSize: 50, imageOpacity: 25 };

/** Whether there is anything to write on the pages. */
export const hasPageText = ({ numbers, watermark, image }) =>
  (Boolean(numbers) && numbers !== "none") || Boolean(watermark?.trim()) || Boolean(image);

/** What is set, in one line, for `total` pages. */
export function pageTextSummary({ numbers, ofTotal, watermark, image }, total) {
  const place = numbers !== "none" && NUMBER_PLACES.find((one) => one.value === numbers)?.label;
  const word = watermark?.trim();
  return [place, place && ofTotal && `1 of ${total}`, word && `“${word}”`, image && "Image"].filter(Boolean).join(" · ") || "None";
}

/** Where the watermark image goes on a page: in the middle, its shape kept, `x` and `y` its top left corner. */
export function imageMark({ width, height }, { image, imageSize, imageOpacity }) {
  if (!image) return null;
  const share = imageSize / 100;
  const scale = Math.min((width * share) / image.width, (height * share) / image.height);
  const [across, down] = [image.width * scale, image.height * scale];
  return { x: (width - across) / 2, y: (height - down) / 2, width: across, height: down, opacity: imageOpacity / 100 };
}

export const NUMBER_PLACES = [
  { value: "none", label: "None" },
  { value: "bottom", label: "Bottom centre" },
  { value: "bottom-right", label: "Bottom right" },
  { value: "top-right", label: "Top right" },
];

export const MAX_WATERMARK = 60;

// The PDF's built-in Helvetica draws these and no others, so anything else shows as "?".
const UNDRAWABLE = /[^\x20-\x7e\xa0-\xff\u20ac\u2018\u2019\u201c\u201d\u2013\u2014\u2022\u2026]/gu;
export const printable = (text) => text.replace(/\s+/g, " ").replace(UNDRAWABLE, "?");

/**
 * What to write on one page, `width` by `height` points as it is seen. Each item is centred on `x` along its baseline,
 * `y` down from the top, and turned `angle` degrees anticlockwise. `widthOf(text, bold)` is its width at size 1.
 */
export function pageText({ width, height }, { number, total }, { numbers, ofTotal, watermark }, widthOf, least = 0) {
  const items = [];
  const short = Math.min(width, height);

  const word = printable(watermark ?? "").trim();
  if (word) {
    // Along the diagonal from the bottom left, as large as three quarters of it takes.
    const turn = Math.atan2(height, width);
    const size = Math.min((Math.hypot(width, height) * 0.75) / widthOf(word, true), short * 0.2);
    // The baseline sits below the middle by about half a capital's height, so that the letters are centred.
    const off = size * 0.35;
    items.push({
      text: word, size, bold: true, gray: 0.5, opacity: 0.25, angle: (turn * 180) / Math.PI,
      x: width / 2 + Math.sin(turn) * off, y: height / 2 + Math.cos(turn) * off,
    });
  }

  if (numbers && numbers !== "none") {
    const text = ofTotal ? `${number} of ${total}` : String(number);
    const size = Math.max(8, short * 0.018, short * least);
    const inset = short * 0.04;
    items.push({
      text, size, bold: false, gray: 0.25, opacity: 1, angle: 0,
      x: numbers === "bottom" ? width / 2 : width - inset - (widthOf(text, false) * size) / 2,
      y: numbers.startsWith("top") ? inset + size : height - inset,
    });
  }
  return items;
}

/**
 * Where to start drawing an item on a PDF page: `crop` is the page's visible box and `rotation` how far a reader turns
 * it, clockwise. Text is drawn from its left end, in the page's own coordinates, which run upwards.
 */
export function placeOnPage(item, textWidth, crop, rotation) {
  const turn = ((rotation % 360) + 360) % 360;
  const height = turn % 180 ? crop.width : crop.height;
  const along = (item.angle * Math.PI) / 180;
  // The left end, as seen, measured from the bottom left.
  const u = item.x - (Math.cos(along) * textWidth) / 2;
  const v = height - item.y - (Math.sin(along) * textWidth) / 2;
  const { x, y, width: w, height: h } = crop;
  const [px, py] =
    turn === 90 ? [x + w - v, y + u] : turn === 180 ? [x + w - u, y + h - v] : turn === 270 ? [x + v, y + h - u] : [x + u, y + v];
  return { x: px, y: py, angle: item.angle + turn };
}
