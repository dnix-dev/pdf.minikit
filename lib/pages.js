/** The page timeline: every change the user makes is applied to this list. */

export const pagesOf = (file) =>
  Array.from({ length: file.pageCount }, (_, index) => ({
    id: `${file.id}:${index}`,
    fileId: file.id,
    index,
    rotation: 0,
  }));

export const rotatePages = (pages, ids, by) =>
  pages.map((page) =>
    ids.has(page.id) ? { ...page, rotation: (page.rotation + by + 360) % 360 } : page,
  );

/** Puts an image where the user dragged it, or back to automatic when `place` is missing. */
export const placePage = (pages, id, place) =>
  pages.map((page) => (page.id === id ? { ...page, place } : page));

export const deletePages = (pages, ids) => pages.filter((page) => !ids.has(page.id));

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
