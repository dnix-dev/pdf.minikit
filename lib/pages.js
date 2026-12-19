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

/** Puts an image where the user dragged it, or back to automatic when `place` is missing. */
export const placePage = (pages, id, place) =>
  pages.map((page) => (page.id === id ? { ...page, place } : page));

/** The pages of the output: images that follow one another share a page, up to `perPage`. */
export function groupPages(pages, isImage, perPage) {
  const groups = [];
  let open = null;
  for (const page of pages) {
    if (!isImage(page)) {
      groups.push([page]);
      open = null;
    } else if (
      open &&
      !page.perPage &&
      page.startsAt !== perPage &&
      open.length < Number(open[0].perPage ?? perPage)
    ) {
      open.push(page);
    } else {
      groups.push((open = [page]));
    }
  }
  return groups;
}

/** Sets the shape of the chosen pages; no shape means the page layout settings decide. */
export const shapePages = (pages, ids, orientation) =>
  pages.map((page) => (ids.has(page.id) ? { ...page, orientation } : page));

/** The images added on top of one PDF page. */
export const stampPage = (pages, id, stamps) =>
  pages.map((page) => (page.id === id ? { ...page, stamps } : page));

// A shared page's settings live on its first image: `perPage` is its own number of images,
// and `startsAt` keeps its grouping (it holds the default the grouping was made for).
function splitMarks({ startsAt, perPage, ...page }) {
  return [page, startsAt || perPage ? { startsAt, perPage } : null];
}

/** Hands the settings of a page whose first image is leaving to the next one on it. */
function handOn(pages, groups, leaving) {
  const marks = new Map();
  for (const group of groups) {
    const [first, ...rest] = group;
    const mark = splitMarks(first)[1];
    const heir = rest.find((page) => !leaving.has(page.id));
    if (mark && heir && leaving.has(first.id)) marks.set(heir.id, mark);
  }
  return pages.map((page) => (marks.has(page.id) ? { ...page, ...marks.get(page.id) } : page));
}

/** `groups` is the current grouping, so that shared pages keep their settings. */
export const deletePages = (pages, ids, groups = []) =>
  handOn(pages, groups, ids).filter((page) => !ids.has(page.id));

/** Gives images their own number per page, a page at a time; no number means the default. */
export function setPerPage(pages, isImage, ids, perPage) {
  const next = [...pages];
  let room = 0;
  pages.forEach((page, at) => {
    if (!ids.has(page.id) || !isImage(page)) return;
    if (room > 0) return void room--;
    next[at] = { ...splitMarks(next[at])[0], perPage };
    if (!perPage) return;
    // The images that follow are free to move onto this page.
    for (let i = at + 1; i < at + Number(perPage) && next[i] && isImage(next[i]) && !next[i].perPage; i++) {
      next[i] = splitMarks(next[i])[0];
    }
    room = Number(perPage) - 1;
  });
  return next;
}

/** Moves a whole output page to where another one is, keeping every group as it is. */
export function moveGroup(pages, isImage, perPage, fromId, toId) {
  const groups = groupPages(pages, isImage, perPage);
  const find = (id) => groups.findIndex((group) => group.some((page) => page.id === id));
  const [from, to] = [find(fromId), find(toId)];
  if (from < 0 || to < 0 || from === to) return pages;
  const next = groups.map(([first, ...rest]) => [isImage(first) ? { ...first, startsAt: perPage } : first, ...rest]);
  next.splice(to, 0, ...next.splice(from, 1));
  return next.flat();
}

/**
 * Moves every output page holding one of `ids` so that they sit together from page number
 * `position`, or as near the end as they fit.
 */
export function moveTo(pages, isImage, perPage, ids, position) {
  const groups = groupPages(pages, isImage, perPage);
  const chosen = (group) => group.some((page) => ids.has(page.id));
  const next = groups.filter((group) => !chosen(group));
  const at = Math.min(Math.max(position, 1) - 1, next.length);
  next.splice(at, 0, ...groups.filter(chosen));
  if (next.every((group, i) => group[0].id === groups[i][0].id)) return pages;
  return next.flatMap(([first, ...rest]) => [isImage(first) ? { ...first, startsAt: perPage } : first, ...rest]);
}

export function movePage(pages, fromId, toId, groups = []) {
  const from = pages.findIndex((page) => page.id === fromId);
  const to = pages.findIndex((page) => page.id === toId);
  if (from < 0 || to < 0 || from === to) return pages;
  // A page's settings belong to its place, so they stay behind for the next image.
  const next = handOn(pages, groups, new Set([fromId]));
  let [moved] = splitMarks(next.splice(from, 1)[0]);
  // Dropped onto the first image of a page, it becomes the first one.
  const target = next.findIndex((page) => page.id === toId);
  const [rest, mark] = splitMarks(next[target]);
  if (to < from && mark) {
    moved = { ...moved, ...mark };
    next[target] = rest;
  }
  next.splice(to, 0, moved);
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
