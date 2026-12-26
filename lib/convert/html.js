import { elements, parseHtml } from "./xml.js";
import { HEADING_SIZES } from "./writer.js";

const COLOURS = {
  black: "000000", white: "FFFFFF", red: "FF0000", green: "008000", blue: "0000FF", yellow: "FFFF00", gray: "808080",
  grey: "808080", orange: "FFA500", purple: "800080", navy: "000080", teal: "008080", maroon: "800000", silver: "C0C0C0",
  lime: "00FF00", aqua: "00FFFF", fuchsia: "FF00FF", olive: "808000", brown: "A52A2A", pink: "FFC0CB",
};

/** A CSS colour as RRGGBB, or null when it is one that cannot be read. */
export function cssColour(value) {
  if (!value) return null;
  const text = value.trim().toLowerCase();
  let match = text.match(/^#([0-9a-f]{3})$/);
  if (match) return [...match[1]].map((c) => c + c).join("").toUpperCase();
  match = text.match(/^#([0-9a-f]{6})/);
  if (match) return match[1].toUpperCase();
  match = text.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/);
  if (match) return [match[1], match[2], match[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("").toUpperCase();
  return COLOURS[text] ?? null;
}

function cssFor(node) {
  const out = {};
  for (const part of (node.attrs.style ?? "").split(";")) {
    const at = part.indexOf(":");
    if (at > 0) out[part.slice(0, at).trim().toLowerCase()] = part.slice(at + 1).trim();
  }
  return out;
}

const pointSize = (value, base) => {
  const match = /^([\d.]+)\s*(px|pt|em|rem|%)?$/.exec(value ?? "");
  if (!match) return undefined;
  const n = parseFloat(match[1]);
  switch (match[2]) {
    case "pt": return n;
    case "em": case "rem": return n * base;
    case "%": return (n / 100) * base;
    default: return n * 0.75;
  }
};

const SKIPPED = new Set(["script", "style", "head", "noscript", "template", "svg", "iframe", "object", "canvas", "audio", "video", "select", "button"]);
const INLINE_FONTS = new Set(["code", "kbd", "tt", "samp"]);

function dataImage(src) {
  const match = /^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i.exec(src ?? "");
  if (!match) return null;
  try {
    const text = atob(match[2].replace(/\s+/g, ""));
    const data = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) data[i] = text.charCodeAt(i);
    return { type: "image", data, mime: match[1].toLowerCase() };
  } catch {
    return null;
  }
}

/** Collects blocks as the tree is walked: text goes into the open paragraph. */
class Builder {
  constructor(shared) {
    this.shared = shared;
    this.blocks = [];
    this.para = null;
  }

  open(props) {
    this.flush();
    this.para = { type: "p", runs: [], ...props };
    return this.para;
  }

  flush() {
    const { para } = this;
    this.para = null;
    if (!para) return;
    const last = para.runs[para.runs.length - 1];
    if (last && !para.pre && last.text) last.text = last.text.replace(/\s+$/, "");
    if (para.runs.some((run) => run.br || (run.text ?? "") !== "")) this.blocks.push(para);
  }

  text(raw, style, props) {
    let text = raw;
    if (!props.pre) text = text.replace(/[ \t\r\n\f]+/g, " ");
    else text = text.replace(/\r\n?/g, "\n");
    if (!this.para) {
      if (text.trim() === "" && !props.pre) return;
      this.open({ ...props.base });
    }
    const runs = this.para.runs;
    if (!props.pre) {
      const before = runs[runs.length - 1];
      if (!before || before.br || /\s$/.test(before.text ?? "")) text = text.replace(/^ /, "");
    }
    if (text === "") return;
    if (props.pre) {
      text.split("\n").forEach((part, i) => {
        if (i > 0) runs.push({ br: true });
        if (part) runs.push({ text: part, ...style });
      });
    } else runs.push({ text, ...style });
  }
}

/** Reads an HTML document into the blocks that the writer lays out. */
export function htmlToDoc(source, { title } = {}) {
  const root = parseHtml(source);
  const shared = { notes: [], remotePictures: 0, title: null };
  const builder = new Builder(shared);

  const find = (node, name) => {
    for (const child of elements(node)) {
      if (child.name === name) return child;
      const inner = find(child, name);
      if (inner) return inner;
    }
    return null;
  };
  const head = find(root, "title");
  if (head) shared.title = head.children.filter((c) => typeof c === "string").join("").trim();
  const body = find(root, "body") ?? root;

  function walk(node, b, style, props) {
    if (typeof node === "string") {
      b.text(node, style, props);
      return;
    }
    const { name } = node;
    if (SKIPPED.has(name) || node.attrs.hidden !== undefined) return;
    const css = cssFor(node);
    if (css.display === "none") return;

    let nextStyle = style;
    const set = (extra) => (nextStyle = { ...nextStyle, ...extra });
    if (name === "b" || name === "strong" || name === "th") set({ bold: true });
    if (name === "i" || name === "em" || name === "cite" || name === "dfn" || name === "var") set({ italic: true });
    if (name === "u" || name === "ins") set({ underline: true });
    if (name === "s" || name === "strike" || name === "del") set({ strike: true });
    if (INLINE_FONTS.has(name)) set({ family: "mono", size: (props.base.size ?? 11) * 0.9 });
    if (name === "sup") set({ sup: true });
    if (name === "sub") set({ sub: true });
    if (name === "mark") set({ bg: "FFFF00" });
    if (name === "small") set({ size: (props.base.size ?? 11) * 0.85 });
    if (name === "a" && node.attrs.href) set({ link: node.attrs.href });
    if (name === "font") {
      const colour = cssColour(node.attrs.color);
      if (colour) set({ color: colour });
    }
    if (css.color && cssColour(css.color)) set({ color: cssColour(css.color) });
    if (css["background-color"] && cssColour(css["background-color"])) set({ bg: cssColour(css["background-color"]) });
    if (css["font-weight"] && (/bold/.test(css["font-weight"]) || Number(css["font-weight"]) >= 600)) set({ bold: true });
    if (/italic|oblique/.test(css["font-style"] ?? "")) set({ italic: true });
    if (/underline/.test(css["text-decoration"] ?? "")) set({ underline: true });
    if (/line-through/.test(css["text-decoration"] ?? "")) set({ strike: true });
    const size = pointSize(css["font-size"], props.base.size ?? 11);
    if (size && size >= 5 && size <= 72) set({ size });
    if (/mono|courier|consolas/i.test(css["font-family"] ?? "")) set({ family: "mono" });
    else if (/serif|times|georgia|garamond/i.test(css["font-family"] ?? "") && !/sans/i.test(css["font-family"] ?? "")) set({ family: "serif" });

    const align = css["text-align"] ?? node.attrs.align ?? (name === "center" ? "center" : null);
    const alignProp = ["left", "center", "right", "justify"].includes(align) ? { align } : {};

    const recurse = (nextProps = props, target = b) => {
      for (const child of node.children) walk(child, target, nextStyle, nextProps);
    };

    switch (name) {
      case "br":
        if (!b.para) b.open({ ...props.base });
        b.para.runs.push({ br: true });
        return;
      case "hr":
        b.flush();
        b.blocks.push({ type: "rule" });
        return;
      case "img": {
        b.flush();
        const image = dataImage(node.attrs.src);
        if (image) b.blocks.push(image);
        else shared.remotePictures++;
        return;
      }
      case "h1": case "h2": case "h3": case "h4": case "h5": case "h6": {
        const level = Number(name[1]);
        b.open({ heading: level, size: HEADING_SIZES[level], bold: true, before: level < 3 ? 14 : 10, after: 6, keepNext: true, ...props.base, ...alignProp, ...(props.base.size ? {} : {}) });
        b.para.size = HEADING_SIZES[level];
        recurse();
        b.flush();
        return;
      }
      case "p": case "dt": {
        b.open({ ...props.base, after: 8, ...alignProp });
        recurse();
        b.flush();
        return;
      }
      case "div": case "section": case "article": case "header": case "footer": case "nav": case "aside": case "figure":
      case "figcaption": case "center": case "form": case "main": case "address": case "details": case "summary": case "dl": {
        b.flush();
        recurse({ ...props, base: { ...props.base, ...alignProp } });
        b.flush();
        return;
      }
      case "dd": {
        b.flush();
        recurse({ ...props, base: { ...props.base, indentLeft: (props.base.indentLeft ?? 0) + 24 } });
        b.flush();
        return;
      }
      case "blockquote": {
        b.flush();
        recurse({ ...props, base: { ...props.base, indentLeft: (props.base.indentLeft ?? 0) + 24, quote: true, color: "555555", after: 8 } });
        b.flush();
        return;
      }
      case "pre": {
        b.flush();
        const base = { ...props.base, pre: true, family: "mono", size: 9.5, shade: "F4F4F4", after: 8 };
        b.open(base);
        recurse({ ...props, pre: true, base });
        b.flush();
        return;
      }
      case "ul": case "ol": {
        b.flush();
        const depth = props.depth ?? 0;
        // The indent from outside any list (a block quote, say); each list level adds its own.
        const outside = props.outside ?? props.base.indentLeft ?? 0;
        const list = { ordered: name === "ol", number: Number(node.attrs.start ?? 1) - 1, depth };
        const bullets = ["\u2022", "\u2013", "\u2022"];
        for (const item of node.children) {
          if (typeof item === "string" || item.name !== "li") {
            if (typeof item !== "string") walk(item, b, nextStyle, props);
            continue;
          }
          list.number++;
          const marker = list.ordered ? `${list.number}.` : bullets[depth % bullets.length];
          const base = { ...props.base, indentLeft: 20 * (depth + 1) + outside, indentFirst: -16, marker, after: 3 };
          b.open(base);
          // The marker belongs to the first paragraph of the item only.
          const inner = { ...props, depth: depth + 1, base, list, outside };
          let first = true;
          for (const child of item.children) {
            if (typeof child !== "string" && (child.name === "ul" || child.name === "ol")) {
              b.flush();
              walk(child, b, nextStyle, { ...inner, base: { ...base, marker: undefined, indentFirst: 0 } });
              first = false;
              continue;
            }
            if (!b.para && !first) b.open({ ...base, marker: undefined, indentFirst: 0 });
            walk(child, b, nextStyle, inner);
          }
          b.flush();
        }
        return;
      }
      case "table": {
        b.flush();
        const rows = [];
        let headerRows = 0;
        const collect = (parent, inHead) => {
          for (const child of elements(parent)) {
            if (child.name === "tr") {
              const cells = [];
              let hasHeader = false;
              for (const cell of elements(child)) {
                if (cell.name !== "td" && cell.name !== "th") continue;
                if (cell.name === "th") hasHeader = true;
                const inner = new Builder(shared);
                const cellCss = cssFor(cell);
                const cellProps = { ...props, base: { ...props.base, size: props.base.size, indentLeft: 0, indentFirst: 0, marker: undefined } };
                const cellStyle = cell.name === "th" ? { ...nextStyle, bold: true } : nextStyle;
                for (const part of cell.children) walk(part, inner, cellStyle, cellProps);
                inner.flush();
                const shade = cssColour(cellCss["background-color"] ?? cell.attrs.bgcolor);
                const cellAlign = cellCss["text-align"] ?? cell.attrs.align;
                cells.push({
                  blocks: inner.blocks,
                  span: Math.max(1, parseInt(cell.attrs.colspan ?? "1", 10) || 1),
                  header: cell.name === "th",
                  ...(shade ? { shade } : {}),
                  ...(["center", "right"].includes(cellAlign) ? { align: cellAlign } : {}),
                });
              }
              rows.push({ cells });
              if (rows.length === headerRows + 1 && (inHead || hasHeader)) headerRows++;
            } else if (["thead", "tbody", "tfoot"].includes(child.name)) collect(child, child.name === "thead");
          }
        };
        collect(node, false);
        if (rows.length) b.blocks.push({ type: "table", rows, headerRows, borders: node.attrs.border !== "0" });
        return;
      }
      default:
        // Inline elements and anything unknown: the text inside is kept.
        recurse();
    }
  }

  walk(body, builder, {}, { base: { size: 11 } });
  builder.flush();
  const notes = [...shared.notes];
  if (shared.remotePictures) {
    notes.push(`${shared.remotePictures} picture${shared.remotePictures === 1 ? "" : "s"} linked from the web ${shared.remotePictures === 1 ? "was" : "were"} left out.`);
  }
  return { blocks: builder.blocks, title: title ?? shared.title ?? undefined, notes };
}
