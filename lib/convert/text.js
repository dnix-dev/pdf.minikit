/** Plain text, as one monospaced paragraph for each run of lines. */

/** The text of a file, whatever its encoding marker says (UTF-8 unless a UTF-16 mark is there). */
export function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  return text.replace(/^\uFEFF/, "");
}

export function textToDoc(text, { title } = {}) {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\f/g, "\n").split("\n");
  const blocks = [];
  let group = [];
  let gap = 0;
  const flush = () => {
    if (!group.length) return;
    const runs = [];
    group.forEach((line, i) => {
      if (i) runs.push({ br: true });
      if (line) runs.push({ text: line });
    });
    blocks.push({ type: "p", runs, pre: true, family: "mono", size: 10, after: 0 });
    group = [];
  };
  for (const line of lines) {
    if (line.trim() === "") {
      if (group.length) {
        flush();
        gap = 0;
      }
      gap++;
      continue;
    }
    if (gap && blocks.length) blocks[blocks.length - 1].after = 12 * gap;
    gap = 0;
    group.push(line);
    // Long files are cut into pieces so that no paragraph is huge.
    if (group.length >= 200) flush();
  }
  flush();
  return { blocks, title };
}
