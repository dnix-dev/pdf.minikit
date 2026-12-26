/** Rows of cells as the tables of a landscape document, wide ones split into column groups. */

const PAGE = { width: 841.89, height: 595.28, top: 36, right: 36, bottom: 36, left: 36 };
const USABLE = PAGE.width - PAGE.left - PAGE.right;
const MAX_ROWS = 20000;

const isNumber = (text) => /^[-+(]?[$€£¥]?\s?[\d,]*\.?\d+(?:e[-+]?\d+)?\s?%?\)?$/i.test(text.trim()) && text.trim() !== "";

/** How wide a column's text is at a size, roughly. The writer measures it exactly when it draws. */
const guess = (rows, column, size) => {
  let longest = 3;
  for (const row of rows) longest = Math.max(longest, Math.min((row[column] ?? "").length, 38));
  return longest * size * 0.5 + 10;
};

/**
 * The blocks for one sheet: a heading and the table. `rows` is an array of arrays of strings.
 * The text size is chosen so that the table fits across the page, down to 6 points; if it still
 * does not, the columns are split into groups, each with the first column repeated.
 */
export function sheetBlocks(name, rows, { heading = true } = {}) {
  const blocks = [];
  let trimmed = rows.slice(0, MAX_ROWS).map((row) => row.map((cell) => cell ?? ""));
  // Empty rows and columns at the edges are not part of the table.
  while (trimmed.length && trimmed[trimmed.length - 1].every((c) => c === "")) trimmed.pop();
  const width = Math.max(0, ...trimmed.map((row) => {
    let last = row.length;
    while (last > 0 && row[last - 1] === "") last--;
    return last;
  }));
  trimmed = trimmed.map((row) => Array.from({ length: width }, (_, i) => row[i] ?? ""));
  const notes = [];
  if (rows.length > MAX_ROWS) notes.push(`${name || "A sheet"} has ${rows.length} rows; only the first ${MAX_ROWS} are shown.`);
  if (heading && name) blocks.push({ type: "p", runs: [{ text: name }], heading: 2, size: 14, bold: true, after: 6, keepNext: true });
  if (!width || !trimmed.length) {
    if (heading && name) blocks.push({ type: "p", runs: [{ text: "(empty)", italic: true }], color: "777777" });
    return { blocks, notes };
  }

  let size = 9;
  const total = (s) => Array.from({ length: width }, (_, i) => guess(trimmed, i, s)).reduce((a, b) => a + b, 0);
  while (size > 6 && total(size) > USABLE) size -= 0.5;

  const groups = [];
  if (total(size) <= USABLE * 1.15) groups.push(Array.from({ length: width }, (_, i) => i));
  else {
    // Too wide even when small: the columns go on in groups, each with the first column in front.
    let current = [0];
    let used = guess(trimmed, 0, size);
    for (let i = 1; i < width; i++) {
      const w = guess(trimmed, i, size);
      if (used + w > USABLE && current.length > 1) {
        groups.push(current);
        current = [0];
        used = guess(trimmed, 0, size);
      }
      current.push(i);
      used += w;
    }
    if (current.length > 1 || !groups.length) groups.push(current);
  }

  groups.forEach((columns, g) => {
    if (g > 0 && heading && name) {
      blocks.push({ type: "p", runs: [{ text: `${name} (continued)`, italic: true }], size: 10, color: "555555", before: 10, after: 4, keepNext: true });
    }
    blocks.push({
      type: "table",
      borders: true,
      headerRows: 1,
      rows: trimmed.map((row, r) => ({
        cells: columns.map((c) => {
          const text = row[c];
          return {
            blocks: [{ type: "p", runs: text === "" ? [] : [{ text }], size, ...(r === 0 ? { bold: true } : {}) }],
            ...(r === 0 ? { shade: "EDEDED" } : {}),
            ...(r > 0 && isNumber(text) ? { align: "right" } : {}),
          };
        }),
      })),
    });
  });
  return { blocks, notes };
}

export const sheetPage = PAGE;

/** Comma, semicolon or tab separated text as rows. */
export function parseDelimited(text) {
  const source = text.replace(/\r\n?/g, "\n");
  const first = source.split("\n", 5).join("\n");
  const counts = { ",": 0, ";": 0, "\t": 0 };
  let quoted = false;
  for (const char of first) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && char in counts) counts[char]++;
  }
  const delimiter = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [];
  let cell = "";
  quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export function csvToDoc(text, { title } = {}) {
  const { blocks, notes } = sheetBlocks("", parseDelimited(text), { heading: false });
  return { blocks, title, notes, page: PAGE };
}
