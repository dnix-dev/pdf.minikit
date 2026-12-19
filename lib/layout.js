/** Page sizes and margins in PDF points (72 per inch). */
export const PAGE_SIZES = { a4: [595.28, 841.89], letter: [612, 792] };
export const MARGINS = { none: 0, small: 18, medium: 36 };

export const DEFAULT_IMAGE_OPTIONS = {
  size: "a4",
  orientation: "auto",
  margin: "none",
  position: "center",
  align: "center",
  quality: "best",
  // "keep": pages keep their own sizes. "match": images follow the PDF pages.
  // "all": every page is converted to one size.
  pages: "match",
};

/**
 * Where an image goes on its page.
 * @param {number} width image width in pixels
 * @param {number} height image height in pixels
 */
export function layoutImage(width, height, { size, orientation, margin }) {
  const gap = MARGINS[margin];

  if (size === "original") {
    // Pixels at 96 per inch, which is how screens show them.
    const box = { x: gap, y: gap, width: width * 0.75, height: height * 0.75 };
    return { page: [box.width + gap * 2, box.height + gap * 2], box, area: box };
  }

  const [short, long] = PAGE_SIZES[size];
  const landscape = orientation === "landscape" || (orientation === "auto" && width > height);
  return fitOnPage(width, height, landscape ? [long, short] : [short, long], gap);
}

/** Centres content on a page of the given size, as large as the margin allows. */
function fitOnPage(width, height, page, gap) {
  return fitInArea(width, height, page, [page[0] - gap * 2, page[1] - gap * 2]);
}

/** Centres content in an area in the middle of a page. */
function fitInArea(width, height, page, [areaWidth, areaHeight]) {
  const scale = Math.min(areaWidth / width, areaHeight / height);
  const box = { width: width * scale, height: height * scale };
  const centred = (inner, outer) => (outer - inner) / 2;
  return {
    page,
    box: { ...box, x: centred(box.width, page[0]), y: centred(box.height, page[1]) },
    area: { x: centred(areaWidth, page[0]), y: centred(areaHeight, page[1]), width: areaWidth, height: areaHeight },
  };
}

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

/**
 * Moves an image to where the user wants it. `options` holds the menus' choice for all
 * images: `position` (top to bottom) and `align` (left to right). `place` is this page's
 * own: either of those, or a dragged centre (`cx`, `cy`, as fractions from the top
 * left), and a `scale` relative to the fitted size.
 */
function arrange({ page, box, area }, options, place = {}) {
  const scale = Math.min(place.scale ?? 1, page[0] / box.width, page[1] / box.height);
  const [width, height] = [box.width * scale, box.height * scale];
  const middle = (page[1] - height) / 2;
  const across =
    place.cx === undefined
      ? ({ left: area.x, right: area.x + area.width - width }[place.align ?? options.align] ??
        (page[0] - width) / 2)
      : place.cx * page[0] - width / 2;
  // PDF pages count upwards from the bottom.
  const up =
    place.cy === undefined
      ? ({ top: area.y + area.height - height, bottom: area.y }[place.position ?? options.position] ?? middle)
      : (1 - place.cy) * page[1] - height / 2;
  return {
    page,
    box: { width, height, x: clamp(across, 0, page[0] - width), y: clamp(up, 0, page[1] - height) },
  };
}

/** The page an image goes on, before it is moved. */
function imageSheet(width, height, options, like) {
  if (options.pages === "all") return convertedSheet(width, height, options);
  if (options.pages !== "match" || !like) return layoutImage(width, height, options);

  // The area the PDF page's content covers, after any margin that page was given.
  const [x, y] = like.inset ?? [0, 0];
  const shrunk = fitOnPage(...like.page, like.page, MARGINS[options.margin]).box;
  return fitInArea(width, height, like.page, [shrunk.width * (1 - 2 * x), shrunk.height * (1 - 2 * y)]);
}

const convertedSheet = (width, height, options) =>
  layoutImage(width, height, {
    size: options.size === "original" ? "a4" : options.size,
    // "Match the image" would give pages of two shapes, so it means portrait here.
    orientation: options.orientation === "landscape" ? "landscape" : "portrait",
    margin: options.margin,
  });

/**
 * The page that content is placed on, or null when it stays as it is.
 * `width` and `height` are the content's size as displayed, in any unit.
 * `like` holds `page`, a size in points (the PDF page an image follows, or a PDF page's
 * own size), and for an image `inset`, that PDF page's white border as fractions.
 */
export function sheetFor(width, height, isImage, options, like, place) {
  if (isImage) return arrange(imageSheet(width, height, options, like), options, place);

  let sheet = null;
  if (options.pages === "all") sheet = convertedSheet(width, height, options);
  // PDF pages keep their size. A margin shrinks their content, as it does an image's.
  else if (options.margin !== "none") {
    sheet = fitOnPage(width, height, like?.page ?? [width, height], MARGINS[options.margin]);
  }
  return sheet && { page: sheet.page, box: sheet.box };
}

/**
 * What every page is laid out like: a PDF page its own size, and an image page the size
 * of the PDF page before it, or of the first PDF page when none comes before. `from` is
 * that PDF page. Empty when there are no PDF pages.
 * @returns {Map<string, {page: [number, number], from?: object}>}
 */
export function references(pages, files) {
  const byId = new Map(files.map((file) => [file.id, file]));
  const shownSize = (page) => {
    const [width, height] = byId.get(page.fileId).sizes[page.index];
    return page.rotation % 180 === 0 ? [width, height] : [height, width];
  };
  const isPdf = (page) => byId.get(page.fileId).kind === "pdf";
  const found = new Map();
  let last = pages.find(isPdf);
  if (!last) return found;
  for (const page of pages) {
    if (isPdf(page)) {
      last = page;
      found.set(page.id, { page: shownSize(page) });
    } else {
      found.set(page.id, { page: shownSize(last), from: last });
    }
  }
  return found;
}
