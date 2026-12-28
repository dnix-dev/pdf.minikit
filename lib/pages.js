/** The page timeline: every change the user makes is applied to this list. */

export const pagesOf = (file) =>
  Array.from({ length: file.pageCount }, (_, index) => ({
    id: `${file.id}:${index}`,
    fileId: file.id,
    index,
    rotation: 0,
  }));

export const rotatePages = (pages, ids, by) =>
  pages.map((page) => {
    if (!ids.has(page.id)) return page;
    const turned = { ...page, rotation: (page.rotation + by + 360) % 360 };
    // A stretched image keeps its stretch along its own sides, which have now swapped.
    if (page.place?.stretch && by % 180 !== 0) turned.place = { ...page.place, stretch: 1 / page.place.stretch };
    return turned;
  });

/** Turns a page's picture a quarter turn clockwise where it lies: the page keeps its shape. */
export const spinPicture = (pages, id) =>
  rotatePages(pages, new Set([id]), 90).map((page) => (page.id === id ? { ...page, spun: ((page.spun ?? 0) + 90) % 360 } : page));

/** Puts an image where the user dragged it, or back to automatic when `place` is missing. */
export const placePage = (pages, id, place) =>
  pages.map((page) => (page.id === id ? { ...page, place } : page));

/** The pages of the output, each held as a list of one page, which is how the preview and the export read them. */
export const groupPages = (pages) => pages.map((page) => [page]);

/** Sets the shape of the chosen pages; no shape means the page layout settings decide. */
export const shapePages = (pages, ids, orientation) =>
  pages.map((page) => (ids.has(page.id) ? { ...page, orientation } : page));

/** The images added on top of one PDF page. */
export const stampPage = (pages, id, stamps) =>
  pages.map((page) => (page.id === id ? { ...page, stamps } : page));

export const deletePages = (pages, ids) => pages.filter((page) => !ids.has(page.id));

/**
 * Moves every page in `ids` so that they sit together from page number `position`, or as
 * near the end as they fit.
 */
export function moveTo(pages, ids, position) {
  const next = pages.filter((page) => !ids.has(page.id));
  const at = Math.min(Math.max(position, 1) - 1, next.length);
  next.splice(at, 0, ...pages.filter((page) => ids.has(page.id)));
  if (next.every((page, i) => page.id === pages[i].id)) return pages;
  return next;
}

export function movePage(pages, fromId, toId) {
  const from = pages.findIndex((page) => page.id === fromId);
  const to = pages.findIndex((page) => page.id === toId);
  if (from < 0 || to < 0 || from === to) return pages;
  const next = [...pages];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Inserts before the given page, or at the end if there is none. */
export function insertPages(pages, added, beforeId) {
  const at = pages.findIndex((page) => page.id === beforeId);
  return at < 0 ? [...pages, ...added] : [...pages.slice(0, at), ...added, ...pages.slice(at)];
}

/**
 * Click selects one page, Ctrl/Cmd-click toggles, Shift-click selects a run.
 * @returns {Set<string>}
 */
export function select(pages, selected, id, anchorId, { toggle, range }) {
  if (range && anchorId) {
    const ids = pages.map((page) => page.id);
    const [start, end] = [ids.indexOf(anchorId), ids.indexOf(id)].sort((a, b) => a - b);
    if (start >= 0) {
      return new Set([...(toggle ? selected : []), ...ids.slice(start, end + 1)]);
    }
  }
  if (toggle) {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    return next;
  }
  return selected.size === 1 && selected.has(id) ? new Set() : new Set([id]);
}

/** Takes an added image off one page and puts it on another, as `stamp`. */
export const moveStamp = (pages, fromId, toId, stamp) =>
  pages.map((page) => {
    if (page.id === fromId) return { ...page, stamps: (page.stamps ?? []).filter((other) => other.id !== stamp.id) };
    if (page.id === toId) return { ...page, stamps: [...(page.stamps ?? []), stamp] };
    return page;
  });
