/** Page sizes and margins in PDF points (72 per inch). */
export const PAGE_SIZES = { a4: [595.28, 841.89], letter: [612, 792] };
export const MARGINS = { none: 0, small: 18, medium: 36 };

export const DEFAULT_IMAGE_OPTIONS = {
  size: "a4",
  orientation: "auto",
  margin: "none",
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
    return { page: [box.width + gap * 2, box.height + gap * 2], box };
  }

  const [short, long] = PAGE_SIZES[size];
  const landscape = orientation === "landscape" || (orientation === "auto" && width > height);
  return fitOnPage(width, height, landscape ? [long, short] : [short, long], gap);
}

/** Centres content on a page of the given size, as large as the margin allows. */
function fitOnPage(width, height, page, gap) {
  const scale = Math.min((page[0] - gap * 2) / width, (page[1] - gap * 2) / height);
  const box = { width: width * scale, height: height * scale };
  return { page, box: { ...box, x: (page[0] - box.width) / 2, y: (page[1] - box.height) / 2 } };
}

/**
 * The blank page that content is placed on, or null when it stays as it is.
 * `width` and `height` are the content's size as displayed, in any unit.
 * `like` holds `page`, a size in points (the PDF page an image follows, or a PDF page's
 * own size), and for an image `inset`, that PDF page's white border as fractions.
 */
export function sheetFor(width, height, isImage, options, like) {
  if (options.pages === "all") {
    return layoutImage(width, height, {
      size: options.size === "original" ? "a4" : options.size,
      // "Match the image" would give pages of two shapes, so it means portrait here.
      orientation: options.orientation === "landscape" ? "landscape" : "portrait",
      margin: options.margin,
    });
  }
  if (!isImage) {
    // PDF pages keep their size. A margin shrinks their content, as it does an image's.
    if (options.margin === "none") return null;
    return fitOnPage(width, height, like?.page ?? [width, height], MARGINS[options.margin]);
  }
  if (options.pages !== "match") return null;
  if (!like) return layoutImage(width, height, options);

  // The area the PDF page's content covers, after any margin that page was given.
  const [pageWidth, pageHeight] = like.page;
  const [x, y] = like.inset ?? [0, 0];
  const shrunk = fitOnPage(pageWidth, pageHeight, like.page, MARGINS[options.margin]).box;
  const area = [shrunk.width * (1 - 2 * x), shrunk.height * (1 - 2 * y)];
  const scale = Math.min(area[0] / width, area[1] / height);
  const box = { width: width * scale, height: height * scale };
  return { page: like.page, box: { ...box, x: (pageWidth - box.width) / 2, y: (pageHeight - box.height) / 2 } };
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
