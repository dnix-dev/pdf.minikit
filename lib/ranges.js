/**
 * Turns "1-3, 4-7, 9" into zero-based page positions, one group per output file.
 * @param {string} text
 * @param {number} total number of pages
 * @returns {number[][]}
 */
export function parseRanges(text, total) {
  const parts = text.split(",").map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) throw new Error("Enter at least one range, for example 1-3, 4-7.");

  return parts.map((part) => {
    const match = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(part);
    if (!match) throw new Error(`"${part}" is not a page or a range.`);
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    if (start < 1 || end > total) throw new Error(`"${part}" is outside pages 1 to ${total}.`);
    if (start > end) throw new Error(`"${part}" ends before it starts.`);
    return Array.from({ length: end - start + 1 }, (_, index) => start - 1 + index);
  });
}
