/** A short name for the file at `index`: A to Z, then 27, 28 and so on. */
export const fileLetter = (index) => (index < 26 ? String.fromCharCode(65 + index) : String(index + 1));
