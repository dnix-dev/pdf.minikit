import { element, elements, parseXml } from "./xml.js";
import { HEADING_SIZES } from "./writer.js";
import { mimeOf, readPackage, resolvePath } from "./zip.js";
import { mergeRuns } from "./docx.js";

const SERIF = /times|georgia|garamond|cambria|palatino|book antiqua|century|baskerville|minion|liberation serif|dejavu serif/i;
const MONO = /courier|consolas|mono|menlo|monaco|liberation mono/i;
const family = (name) => (!name ? undefined : MONO.test(name) ? "mono" : SERIF.test(name) ? "serif" : "sans");

/** A length such as 1.5cm, 0.5in, 12pt or 8px, in points. */
function length(value) {
  const match = /^(-?[\d.]+)\s*(cm|mm|in|pt|px|pc)?$/.exec(value ?? "");
  if (!match) return undefined;
  const n = parseFloat(match[1]);
  return n * ({ cm: 28.3465, mm: 2.83465, in: 72, pt: 1, px: 0.75, pc: 12 }[match[2] ?? "pt"]);
}
const colour = (value) => (/^#[0-9a-f]{6}$/i.test(value ?? "") ? value.slice(1).toUpperCase() : undefined);

export async function odtToDoc(bytes, { title } = {}) {
  const pkg = readPackage(bytes, (name) => name === "content.xml" || name === "styles.xml" || name.startsWith("Pictures/"));
  const contentXml = pkg.text("content.xml");
  if (!contentXml) throw new Error("This is not an OpenDocument text file.");
  const content = parseXml(contentXml);
  const stylesXml = pkg.text("styles.xml");
  const stylesRoot = stylesXml ? parseXml(stylesXml) : null;

  // Every style in either file, by name.
  const styles = new Map();
  const lists = new Map();
  const fonts = new Map();
  const readStyles = (container) => {
    for (const style of elements(container, "style:style")) {
      const text = element(style, "style:text-properties")?.attrs ?? {};
      const para = element(style, "style:paragraph-properties")?.attrs ?? {};
      const cell = element(style, "style:table-cell-properties")?.attrs ?? {};
      const column = element(style, "style:table-column-properties")?.attrs ?? {};
      styles.set(style.attrs["style:name"], { parent: style.attrs["style:parent-style-name"], family: style.attrs["style:family"], text, para, cell, column, outline: style.attrs["style:default-outline-level"] });
    }
    for (const list of elements(container, "text:list-style")) lists.set(list.attrs["style:name"], list);
    for (const face of elements(container, "style:font-face")) fonts.set(face.attrs["style:name"], face.attrs["svg:font-family"] ?? face.attrs["style:name"]);
  };
  for (const root of [stylesRoot, content]) {
    if (!root) continue;
    for (const name of ["office:styles", "office:automatic-styles", "office:font-face-decls"]) readStyles(element(root, name) ?? { children: [] });
  }

  const chain = (name) => {
    const list = [];
    for (let guard = 0; name && styles.has(name) && guard < 20; guard++) {
      list.unshift(styles.get(name));
      name = styles.get(name).parent;
    }
    return list;
  };
  const textProps = (name, base = {}) => {
    const out = { ...base };
    for (const style of chain(name)) {
      const t = style.text;
      if (t["fo:font-weight"]) out.bold = t["fo:font-weight"] === "bold" || Number(t["fo:font-weight"]) >= 600;
      if (t["fo:font-style"]) out.italic = t["fo:font-style"] !== "normal";
      if (t["style:text-underline-style"]) out.underline = t["style:text-underline-style"] !== "none";
      if (t["style:text-line-through-style"]) out.strike = t["style:text-line-through-style"] !== "none";
      if (t["fo:font-size"]) {
        const percent = /^([\d.]+)%$/.exec(t["fo:font-size"]);
        out.size = percent ? (out.size ?? 12) * (parseFloat(percent[1]) / 100) : length(t["fo:font-size"]) ?? out.size;
      }
      if (colour(t["fo:color"])) out.color = colour(t["fo:color"]);
      if (colour(t["fo:background-color"])) out.bg = colour(t["fo:background-color"]);
      const font = family(fonts.get(t["style:font-name"]) ?? t["fo:font-family"]);
      if (font) out.family = font;
      if (t["style:text-position"]) {
        if (/^super/.test(t["style:text-position"])) out.sup = true;
        else if (/^sub/.test(t["style:text-position"])) out.sub = true;
        else if (/^0%/.test(t["style:text-position"])) { out.sup = false; out.sub = false; }
      }
      if (t["fo:text-transform"] === "uppercase" || t["fo:font-variant"] === "small-caps") out.caps = true;
    }
    return out;
  };
  const paraProps = (name) => {
    const out = {};
    for (const style of chain(name)) {
      const p = style.para;
      const align = p["fo:text-align"];
      if (align) out.align = { center: "center", right: "right", end: "right", justify: "justify" }[align] ?? "left";
      if (p["fo:margin-left"] ?? p["fo:margin"]) out.left = length(p["fo:margin-left"] ?? p["fo:margin"]);
      if (p["fo:text-indent"]) out.first = length(p["fo:text-indent"]);
      if (p["fo:margin-top"] ?? p["fo:margin"]) out.before = length(p["fo:margin-top"] ?? p["fo:margin"]);
      if (p["fo:margin-bottom"] ?? p["fo:margin"]) out.after = length(p["fo:margin-bottom"] ?? p["fo:margin"]);
      if (p["fo:break-before"]) out.pageBreakBefore = p["fo:break-before"] === "page";
      if (colour(p["fo:background-color"])) out.shade = colour(p["fo:background-color"]);
      if (p["fo:line-height"]) {
        const percent = /^([\d.]+)%$/.exec(p["fo:line-height"]);
        if (percent) out.lineHeight = Math.min(Math.max(parseFloat(percent[1]) / 100, 0.8), 3);
      }
    }
    return out;
  };

  // The page: the first layout in the styles.
  let page;
  const layout = element(element(stylesRoot, "office:automatic-styles"), "style:page-layout");
  const lp = element(layout, "style:page-layout-properties")?.attrs;
  if (lp && length(lp["fo:page-width"]) > 100) {
    const m = (name) => Math.min(Math.max(length(lp[name]) ?? 56.7, 18), 200);
    page = {
      width: length(lp["fo:page-width"]),
      height: length(lp["fo:page-height"]),
      top: m("fo:margin-top"), right: m("fo:margin-right"), bottom: m("fo:margin-bottom"), left: m("fo:margin-left"),
    };
  }

  const blocks = [];
  const notes = [];

  function inlineRuns(node, props, runs, pictures, link) {
    for (const child of node.children) {
      if (typeof child === "string") {
        if (child) runs.push({ text: child.replace(/[\r\n\t]+/g, " "), ...props, ...(link ? { link } : {}) });
        continue;
      }
      switch (child.name) {
        case "text:span":
          inlineRuns(child, textProps(child.attrs["text:style-name"], props), runs, pictures, link);
          break;
        case "text:s": runs.push({ text: " ".repeat(Math.min(Number(child.attrs["text:c"] ?? 1), 40)), ...props }); break;
        case "text:tab": runs.push({ text: "\t", tab: true, ...props }); break;
        case "text:line-break": runs.push({ br: true }); break;
        case "text:a": inlineRuns(child, props, runs, pictures, child.attrs["xlink:href"] ?? link); break;
        case "text:note": case "text:note-body": case "office:annotation": case "text:bookmark": case "text:bookmark-start": case "text:bookmark-end": case "text:soft-page-break": break;
        case "draw:frame": {
          const image = element(child, "draw:image");
          const href = image?.attrs["xlink:href"];
          const data = href && pkg.bytes(resolvePath("content.xml", href));
          if (data) {
            const w = length(child.attrs["svg:width"]);
            const h = length(child.attrs["svg:height"]);
            pictures.push({ type: "image", data, mime: mimeOf(href), ...(w && h ? { width: w, height: h } : {}) });
          }
          break;
        }
        default: inlineRuns(child, props, runs, pictures, link);
      }
    }
  }

  function paragraph(node, out, extra = {}) {
    const styleName = node.attrs["text:style-name"];
    const base = textProps(styleName);
    const props = { ...paraProps(styleName), ...extra };
    const level = node.name === "text:h" ? Number(node.attrs["text:outline-level"] ?? 1) : undefined;
    const runs = [];
    const pictures = [];
    inlineRuns(node, base, runs, pictures, null);
    const block = {
      type: "p",
      runs: mergeRuns(runs),
      size: base.size ?? (level ? HEADING_SIZES[Math.min(level, 6)] : 11),
      ...(base.family ? { family: base.family } : {}),
      ...(level ? { bold: base.bold ?? true } : base.bold ? { bold: true } : {}),
      ...(base.italic ? { italic: true } : {}),
      ...(base.color ? { color: base.color } : {}),
      align: props.align ?? "left",
      indentLeft: Math.max((props.left ?? 0) + (extra.listLeft ?? 0), 0),
      indentFirst: extra.listFirst ?? props.first ?? 0,
      before: props.before ?? 0,
      after: props.after ?? 0,
      ...(props.lineHeight ? { lineHeight: props.lineHeight } : {}),
      ...(extra.marker ? { marker: extra.marker } : {}),
      ...(level ? { heading: level, keepNext: true } : {}),
      ...(props.pageBreakBefore ? { pageBreakBefore: true } : {}),
      ...(props.shade ? { shade: props.shade } : {}),
    };
    const hasText = block.runs.some((run) => run.br || (run.text ?? "").trim() !== "");
    if (hasText || !pictures.length) out.push(block);
    for (const picture of pictures) out.push({ ...picture, align: block.align });
  }

  function list(node, out, counters, depth) {
    const style = lists.get(node.attrs["text:style-name"]);
    const levelStyle = style && elements(style).find((l) => Number(l.attrs["text:level"]) === depth + 1);
    const numbered = levelStyle?.name === "text:list-level-style-number";
    const format = levelStyle?.attrs["style:num-format"] ?? "1";
    const suffix = levelStyle?.attrs["style:num-suffix"] ?? ".";
    const bullet = ["\u2022", "\u2013", "\u2022"][depth % 3];
    let count = Number(node.attrs["text:start-value"] ?? 0);
    for (const item of elements(node, "text:list-item")) {
      count++;
      let first = true;
      const marker = () => {
        if (!first) return undefined;
        first = false;
        if (!numbered) return bullet;
        const n = count;
        const text = format === "a" ? letter(n, false) : format === "A" ? letter(n, true) : format === "i" ? romanNumeral(n, false) : format === "I" ? romanNumeral(n, true) : String(n);
        return `${text}${suffix}`;
      };
      for (const child of item.children) {
        if (typeof child === "string") continue;
        if (child.name === "text:p" || child.name === "text:h") {
          paragraph(child, out, { marker: marker(), listLeft: 20 * (depth + 1), listFirst: -16, after: 3 });
        } else if (child.name === "text:list") list(child, out, counters, depth + 1);
      }
    }
  }

  function table(node, out) {
    const widths = [];
    const rows = [];
    let headerRows = 0;
    let borders = false;
    const readRows = (parent, header) => {
      for (const child of elements(parent)) {
        if (child.name === "table:table-column") {
          const repeat = Math.min(Number(child.attrs["table:number-columns-repeated"] ?? 1), 100);
          const w = length(styles.get(child.attrs["table:style-name"])?.column["style:column-width"]);
          for (let i = 0; i < repeat; i++) widths.push(w);
        } else if (child.name === "table:table-columns" || child.name === "table:table-header-columns") readRows(child, false);
        else if (child.name === "table:table-header-rows") readRows(child, true);
        else if (child.name === "table:table-row") {
          const cells = [];
          for (const cell of elements(child)) {
            if (cell.name !== "table:table-cell") continue;
            const repeat = Math.min(Number(cell.attrs["table:number-columns-repeated"] ?? 1), cell.children.length ? 20 : 1);
            const props = styles.get(cell.attrs["table:style-name"])?.cell ?? {};
            if (Object.entries(props).some(([k, v]) => /^fo:border/.test(k) && v !== "none")) borders = true;
            const cellBlocks = [];
            contentBlocks(cell, cellBlocks);
            const shade = colour(props["fo:background-color"]);
            for (let i = 0; i < repeat; i++) {
              cells.push({ blocks: cellBlocks, span: Number(cell.attrs["table:number-columns-spanned"] ?? 1), ...(shade ? { shade } : {}) });
            }
          }
          rows.push({ cells });
          if (header) headerRows++;
        }
      }
    };
    readRows(node, false);
    out.push({ type: "table", rows, headerRows, borders, widths: widths.length && widths.every(Boolean) ? widths : undefined });
  }

  function contentBlocks(parent, out, depth = 0) {
    for (const child of parent.children) {
      if (typeof child === "string") continue;
      switch (child.name) {
        case "text:p": case "text:h": paragraph(child, out); break;
        case "text:list": list(child, out, {}, 0); break;
        case "table:table": table(child, out); break;
        case "text:section": case "text:table-of-content": case "text:index-body": case "text:index-title": contentBlocks(child, out, depth + 1); break;
        case "text:table-of-content-source": break;
      }
    }
  }

  const body = element(element(content, "office:body"), "office:text");
  if (!body) throw new Error("This is not an OpenDocument text file.");
  contentBlocks(body, blocks);
  return { blocks, page, title, notes };
}

const letter = (n, upper) => {
  let out = "";
  for (let k = n; k > 0; k = Math.floor((k - 1) / 26)) out = String.fromCharCode(97 + ((k - 1) % 26)) + out;
  return upper ? out.toUpperCase() : out;
};
function romanNumeral(n, upper) {
  const table = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
  let out = "";
  for (const [value, text] of table) while (n >= value) { out += text; n -= value; }
  return upper ? out.toUpperCase() : out;
}
