/** Page sizes and margins in PDF points (72 per inch). */
export const PAGE_SIZES = { a4: [595.28, 841.89], letter: [612, 792] };
// "pdf" copies a PDF page's white border onto image pages, and adds nothing to PDF pages.
export const MARGINS = { none: 0, pdf: 0, small: 18, medium: 36, normal: 72 };
/** The units a custom margin can be typed in: points in one, the largest allowed, decimals. */
export const MARGIN_UNITS = {
  mm: { points: 72 / 25.4, max: 50, decimals: 1 },
  in: { points: 72, max: 2, decimals: 2 },
};

/** A typed margin as a usable number in its unit. */
export const marginNumber = (value, unit) => Math.min(Math.max(Number(value) || 0, 0), MARGIN_UNITS[unit].max);

/** The same margin in another unit. */
export function convertMargin(value, from, to) {
  const converted = (marginNumber(value, from) * MARGIN_UNITS[from].points) / MARGIN_UNITS[to].points;
  return marginNumber(converted.toFixed(MARGIN_UNITS[to].decimals), to);
}

/** The chosen margin in points. */
export function marginOf({ margin, customMargin, marginUnit = "mm" }) {
  if (margin !== "custom") return MARGINS[margin];
  return marginNumber(customMargin, marginUnit) * MARGIN_UNITS[marginUnit].points;
}

export const DEFAULT_IMAGE_OPTIONS = {
  size: "a4",
  orientation: "auto",
  margin: "none",
  // Used when `margin` is "custom", in `marginUnit`: "mm" or "in".
  customMargin: 10,
  marginUnit: "mm",
  position: "center",
  align: "center",
  quality: "best",
  // How many images share a page: "1", "2", "4" or "6".
  perPage: "1",
  // "keep": pages keep their own sizes. "match": images follow the PDF pages.
  // "all": every page is converted to one size.
  pages: "match",
};

/**
 * Where an image goes on its page.
 * @param {number} width image width in pixels
 * @param {number} height image height in pixels
 */
export function layoutImage(width, height, options) {
  const { size, orientation } = options;
  const gap = marginOf(options);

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
function fitOnPage(width, height, page, margin) {
  // A wide margin must still leave room on a small page.
  const gap = Math.min(margin, Math.min(...page) / 4);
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
 * left), a `scale` relative to the fitted size,
 * and `stretch`, how much taller than true proportions the user has made it.
 */
function arrange({ page, box, area }, options, place = {}) {
  const tall = box.height * (place.stretch ?? 1);
  const scale = Math.min(place.scale ?? 1, page[0] / box.width, page[1] / tall);
  const [width, height] = [box.width * scale, tall * scale];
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
    area,
    box: { width, height, x: clamp(across, 0, page[0] - width), y: clamp(up, 0, page[1] - height) },
  };
}

/** The white border of the PDF page an image follows, in points: [sides, top and bottom]. */
const pdfGaps = ({ margin }, like) =>
  margin === "pdf" && like?.inset ? [like.inset[0] * like.page[0], like.inset[1] * like.page[1]] : [0, 0];

/** The same image page with that border around the image. */
function withGaps({ page, box }, [x, y], size) {
  if (!x && !y) return null;
  // At its original size the image stays as it is and the page grows.
  if (size === "original") {
    const grown = [box.width + x * 2, box.height + y * 2];
    return fitInArea(box.width, box.height, grown, [box.width, box.height]);
  }
  const area = [page[0] - Math.min(x, page[0] / 4) * 2, page[1] - Math.min(y, page[1] / 4) * 2];
  return fitInArea(box.width, box.height, page, area);
}

/** The page an image goes on, before it is moved. */
function imageSheet(width, height, options, like) {
  const gaps = pdfGaps(options, like);
  if (options.turn) {
    // A chosen shape needs a paper size, which "original image size" does not have.
    const size = options.size === "original" ? "a4" : options.size;
    options = { ...options, size, orientation: options.turn };
    like = like && { ...like, page: turned(like.page, options.turn) };
  }
  if (options.pages !== "match" || !like) {
    const all = options.pages === "all";
    const sheet = all ? convertedSheet(width, height, options) : layoutImage(width, height, options);
    return withGaps(sheet, gaps, all ? "a4" : options.size) ?? sheet;
  }

  // The area the PDF page's content covers, after any margin that page was given.
  const [x, y] = like.inset ?? [0, 0];
  const shrunk = fitOnPage(...like.page, like.page, marginOf(options)).box;
  return fitInArea(width, height, like.page, [shrunk.width * (1 - 2 * x), shrunk.height * (1 - 2 * y)]);
}

const convertedSheet = (width, height, options) =>
  layoutImage(width, height, {
    size: options.size === "original" ? "a4" : options.size,
    // "Match the image" would give pages of two shapes, so it means portrait here.
    orientation: (options.turn ?? options.orientation) === "landscape" ? "landscape" : "portrait",
    margin: options.margin,
    customMargin: options.customMargin,
    marginUnit: options.marginUnit,
  });

// Columns and rows on a portrait page; a landscape page swaps them.
const GRIDS = { 2: [1, 2], 4: [2, 2], 6: [2, 3] };
const CELL_GAP = 12;

/** The settings for one output page, with what was chosen for its first image or page. */
export const layoutFor = (first, options) => ({
  ...options,
  perPage: first.perPage ?? options.perPage,
  turn: first.orientation,
});

/** The same paper, stood up or laid on its side. */
function turned([width, height], shape) {
  const [short, long] = width < height ? [width, height] : [height, width];
  return shape === "landscape" ? [long, short] : [short, long];
}

/** How many columns and rows of images a shared page of this size holds. */
export const gridShape = ([width, height], perPage) =>
  width > height ? [...GRIDS[perPage]].reverse() : GRIDS[perPage];

/** The shared page for several images, and the cell of the image in `slot`. */
function gridCell(slot, options, like) {
  let page, area;
  if (options.pages === "match" && like) {
    const [x, y] = like.inset ?? [0, 0];
    page = options.turn ? turned(like.page, options.turn) : like.page;
    const { box } = fitOnPage(...page, page, marginOf(options));
    area = [box.width * (1 - 2 * x), box.height * (1 - 2 * y)];
  } else {
    const [short, long] = PAGE_SIZES[options.size === "original" ? "a4" : options.size];
    const gap = marginOf(options);
    const [x, y] = pdfGaps(options, like);
    page = turned([short, long], options.turn ?? options.orientation);
    area = [page[0] - (gap + x) * 2, page[1] - (gap + y) * 2];
  }
  const [columns, rows] = gridShape(page, options.perPage);
  const width = (area[0] - CELL_GAP * (columns - 1)) / columns;
  const height = (area[1] - CELL_GAP * (rows - 1)) / rows;
  // Cells fill left to right, then down. PDF pages count upwards from the bottom.
  const x = (page[0] - area[0]) / 2 + (slot % columns) * (width + CELL_GAP);
  const y = (page[1] + area[1]) / 2 - (Math.floor(slot / columns) + 1) * height - Math.floor(slot / columns) * CELL_GAP;
  return { page, cell: { x, y, width, height } };
}

/** Fits an image in its cell; position, dragging and resizing all work within the cell. */
function placeInCell(width, height, options, like, place, slot) {
  const { page, cell } = gridCell(slot, options, like);
  const size = [cell.width, cell.height];
  const { box, area } = arrange(fitInArea(width, height, size, size), options, place);
  const inPage = (rect) => ({ ...rect, x: rect.x + cell.x, y: rect.y + cell.y });
  return { page, cell, box: inPage(box), area: inPage(area) };
}

/**
 * The page that content is placed on, or null when it stays as it is.
 * `width` and `height` are the content's size as displayed, in any unit.
 * `like` holds `page`, a size in points (the PDF page an image follows, or a PDF page's
 * own size), and for an image `inset`, that PDF page's white border as fractions.
 * `slot` is an image's turn among those sharing its page; `cell` is then returned too.
 * `options.turn` is the shape chosen for this one page, "portrait" or "landscape".
 */
export function sheetFor(width, height, isImage, options, like, place, slot = 0) {
  if (isImage && options.perPage > 1) return placeInCell(width, height, options, like, place, slot);
  if (isImage) return arrange(imageSheet(width, height, options, like), options, place);

  let sheet = null;
  if (options.pages === "all") sheet = convertedSheet(width, height, options);
  // PDF pages keep their size. A margin or a chosen shape refits their content.
  else {
    const own = like?.page ?? [width, height];
    const page = options.turn ? turned(own, options.turn) : own;
    if (marginOf(options) > 0 || page[0] !== own[0]) {
      sheet = fitOnPage(width, height, page, marginOf(options));
    }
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
