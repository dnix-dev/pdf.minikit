/** Undo and redo over the files and page list. */
const LIMIT = 100;

export const createHistory = (present) => ({ past: [], present, future: [] });

export function commit(history, change) {
  const present = change(history.present);
  if (present === history.present) return history;
  return { past: [...history.past, history.present].slice(-LIMIT), present, future: [] };
}

export function undo({ past, present, future }) {
  if (past.length === 0) return { past, present, future };
  return { past: past.slice(0, -1), present: past.at(-1), future: [present, ...future] };
}

export function redo({ past, present, future }) {
  if (future.length === 0) return { past, present, future };
  return { past: [...past, present], present: future[0], future: future.slice(1) };
}
