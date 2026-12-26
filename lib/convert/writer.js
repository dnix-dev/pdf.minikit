import { PDFDocument, PDFString, StandardFonts, rgb } from "pdf-lib";

/**
 * Lays a document out on pages and writes it as a PDF. Every format is first read into the
 * same plain model, so that this is the only place that knows about pages.
 *
 * A document is `{ blocks, page, title, notes }`. A block is one of
 *   { type: "p", runs, align, indentLeft, indentFirst, before, after, marker, heading, size, bold,
 *     italic, family, color, shade, quote, pre, pageBreakBefore, keepNext, lineHeight }
 *   { type: "table", rows: [{ cells: [{ blocks, span, shade, header, align }] }], widths, borders, headerRows }
 *   { type: "image", data, mime, width, height }
 *   { type: "rule" } and { type: "pagebreak" }
 * and a run is { text, bold, italic, underline, strike, family, size, color, bg, link, sup, sub, br, tab }.
 * Sizes are in points.
 */

export const A4 = { width: 595.28, height: 841.89, top: 56.7, right: 56.7, bottom: 56.7, left: 56.7 };

const FAMILIES = {
  sans: ["Helvetica", "HelveticaBold", "HelveticaOblique", "HelveticaBoldOblique"],
  serif: ["TimesRoman", "TimesRomanBold", "TimesRomanItalic", "TimesRomanBoldItalic"],
  mono: ["Courier", "CourierBold", "CourierOblique", "CourierBoldOblique"],
};

// What the standard fonts cannot draw, and the plain letters that stand in for it.
const STAND_IN = {
  "\u2009": " ", "\u202f": " ", "\u00a0": " ", "\u2002": " ", "\u2003": " ", "\u2007": " ", "\u200a": " ",
  "\u2192": "->", "\u2190": "<-", "\u2191": "^", "\u2193": "v", "\u2713": "v", "\u2714": "v", "\u2717": "x",
  "\u2610": "[ ]", "\u2611": "[x]", "\u25cf": "\u2022", "\u25e6": "-", "\u25aa": "\u2022", "\u25a0": "\u2022",
  "\u2212": "-", "\u2010": "-", "\u2011": "-", "\u2043": "-", "\u2033": '"', "\u2032": "'", "\u00ad": "",
  "\u200b": "", "\u200c": "", "\u200d": "", "\ufeff": "", "\u2028": " ", "\u2029": " ", "\u2264": "<=",
  "\u2265": ">=", "\u2260": "!=", "\u2248": "~", "\u221e": "inf", "\u00d7": "\u00d7", "\u2605": "*", "\u2606": "*",
  "\u2026": "\u2026", "\u20ac": "\u20ac", "\u2122": "\u2122",
};

const hexToRgb = (hex) => {
  const value = /^[0-9a-f]{6}$/i.test(hex ?? "") ? hex : "000000";
  return rgb(
    parseInt(value.slice(0, 2), 16) / 255,
    parseInt(value.slice(2, 4), 16) / 255,
    parseInt(value.slice(4, 6), 16) / 255,
  );
};

const HEADING_SIZES = [0, 22, 18, 15, 13, 12, 11];

export class Writer {
  constructor(pdf, defaultSize = 11) {
    this.pdf = pdf;
    this.defaultSize = defaultSize;
    this.fonts = new Map();
    this.sets = new Map();
    this.lost = 0;
    this.lostSample = new Set();
    this.skippedPictures = 0;
  }

  static async create(options = {}) {
    const pdf = await PDFDocument.create();
    const writer = new Writer(pdf, options.defaultSize);
    // The four sans fonts are the usual ones; serif and mono are added when the document uses them.
    await writer.prepare(new Set(["sans", ...(options.families ?? [])]));
    return writer;
  }

  async prepare(families) {
    for (const family of families) {
      for (const key of FAMILIES[family] ?? []) {
        if (this.fonts.has(key)) continue;
        const font = await this.pdf.embedFont(StandardFonts[key]);
        this.fonts.set(key, font);
        this.sets.set(key, new Set(font.getCharacterSet()));
      }
    }
  }

  fontKey(family, bold, italic) {
    const list = FAMILIES[family] ?? FAMILIES.sans;
    return list[(bold ? 1 : 0) + (italic ? 2 : 0)];
  }

  /** The text with every character the font cannot draw replaced, so that drawing never fails. */
  clean(key, text) {
    const set = this.sets.get(key);
    let out = "";
    for (const char of text) {
      const code = char.codePointAt(0);
      if (set.has(code)) {
        out += char;
        continue;
      }
      if (code < 32) continue;
      const stand = STAND_IN[char];
      if (stand !== undefined) {
        out += [...stand].every((c) => set.has(c.codePointAt(0))) ? stand : "?";
        continue;
      }
      const plain = char.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (plain !== char && [...plain].every((c) => set.has(c.codePointAt(0)))) {
        out += plain;
        continue;
      }
      out += "?";
      this.lost++;
      if (this.lostSample.size < 6) this.lostSample.add(char);
    }
    return out;
  }

  /** The runs as words and spaces with their fonts and widths. */
  atomize(p) {
    const atoms = [];
    for (const run of p.runs ?? []) {
      if (run.br) {
        atoms.push({ kind: "br" });
        continue;
      }
      const sup = run.sup || run.sub;
      const style = {
        family: run.family ?? p.family ?? "sans",
        bold: run.bold ?? p.bold ?? false,
        italic: run.italic ?? p.italic ?? false,
        size: (run.size ?? p.size ?? this.defaultSize) * (sup ? 0.65 : 1),
        color: run.color ?? p.color ?? "000000",
        underline: run.underline ?? false,
        strike: run.strike ?? false,
        bg: run.bg ?? null,
        link: run.link ?? null,
        rise: run.sup ? (run.size ?? p.size ?? this.defaultSize) * 0.35 : run.sub ? -(run.size ?? p.size ?? this.defaultSize) * 0.12 : 0,
      };
      if (style.link && !run.color) style.color = "1155CC";
      if (style.link && run.underline === undefined) style.underline = true;
      const key = this.fontKey(style.family, style.bold, style.italic);
      const font = this.fonts.get(key) ?? this.fonts.get(this.fontKey("sans", style.bold, style.italic));
      const fontKey = this.fonts.has(key) ? key : this.fontKey("sans", style.bold, style.italic);
      let text = run.text ?? "";
      if (run.tab) text = "\t";
      if (run.caps) text = text.toUpperCase();
      const parts = p.pre ? text.replace(/\t/g, "    ").split(/( )/) : text.split(/(\s+)/);
      for (const part of parts) {
        if (part === "") continue;
        if (/^\s+$/.test(part) && !p.pre) {
          const tab = part.includes("\t");
          const width = font.widthOfTextAtSize(" ", style.size) * (tab ? 4 : 1);
          atoms.push({ kind: "space", text: " ", width, font, size: style.size, style, fontKey });
        } else if (part === " ") {
          atoms.push({ kind: "space", text: " ", width: font.widthOfTextAtSize(" ", style.size), font, size: style.size, style, fontKey });
        } else {
          const clean = this.clean(fontKey, part);
          atoms.push({ kind: "word", text: clean, width: font.widthOfTextAtSize(clean, style.size), font, size: style.size, style, fontKey });
        }
      }
    }
    return atoms;
  }

  /** Breaks a paragraph into lines that fit `width`. */
  measure(p, width) {
    const left = p.indentLeft ?? 0;
    // A list marker sits in the hanging indent, and the text of the first line starts where the others do.
    const first = p.marker ? left : left + (p.indentFirst ?? 0);
    const baseSize = p.size ?? this.defaultSize;
    const lineMultiple = p.lineHeight ?? 1;
    const atoms = this.atomize(p);
    const lines = [];
    let current = [];
    let currentWidth = 0;
    let available = Math.max(width - first, 20);
    let offset = first;

    const finish = (last) => {
      while (current.length && current[current.length - 1].kind === "space") {
        currentWidth -= current.pop().width;
      }
      const size = current.length ? Math.max(...current.map((atom) => atom.size)) : baseSize;
      lines.push({
        atoms: current,
        width: currentWidth,
        left: offset,
        height: size * 1.2 * lineMultiple,
        baseline: size * 0.95 + size * 0.2 * (lineMultiple - 1),
        last,
        size,
      });
      current = [];
      currentWidth = 0;
      available = Math.max(width - left, 20);
      offset = left;
    };

    for (const atom of atoms) {
      if (atom.kind === "br") {
        finish(true);
        continue;
      }
      if (atom.kind === "space") {
        if (current.length || p.pre) {
          current.push(atom);
          currentWidth += atom.width;
        }
        continue;
      }
      if (currentWidth + atom.width > available && current.some((item) => item.kind === "word")) finish(false);
      if (atom.width > available) {
        // A word longer than the line is cut where it must be.
        let rest = atom.text;
        while (rest.length) {
          let take = rest.length;
          while (take > 1 && atom.font.widthOfTextAtSize(rest.slice(0, take), atom.size) > available - currentWidth) take--;
          const piece = rest.slice(0, take);
          const pieceWidth = atom.font.widthOfTextAtSize(piece, atom.size);
          current.push({ ...atom, text: piece, width: pieceWidth });
          currentWidth += pieceWidth;
          rest = rest.slice(take);
          if (rest.length) finish(false);
        }
        continue;
      }
      current.push(atom);
      currentWidth += atom.width;
    }
    finish(true);

    if (p.marker && lines.length) {
      const first = lines[0];
      const key = this.fontKey(p.family ?? "sans", false, false);
      const marker = this.clean(key, p.marker);
      const size = (p.markerSize ?? Math.min(first.size, baseSize)) * (p.marker === "\u2022" ? 1.25 : 1);
      lines[0].marker = {
        text: marker,
        font: this.fonts.get(key),
        size,
        x: Math.max(left + (p.indentFirst ?? 0), 0),
        width: this.fonts.get(key).widthOfTextAtSize(marker, size),
        color: p.markerColor ?? p.color ?? "000000",
      };
    }
    return { lines, height: lines.reduce((sum, line) => sum + line.height, 0) };
  }

  /** Draws one measured line, with its top at `yTop` (measured down from the top of the page). */
  paintLine(page, pageHeight, line, x, yTop, width, p = {}) {
    const align = p.align ?? "left";
    const room = width - line.left;
    let at = x + line.left;
    if (align === "center") at += Math.max((room - line.width) / 2, 0);
    else if (align === "right") at += Math.max(room - line.width, 0);
    const spaces = line.atoms.filter((atom) => atom.kind === "space").length;
    const stretch = align === "justify" && !line.last && spaces > 0 ? Math.max((room - line.width) / spaces, 0) : 0;
    const baseY = pageHeight - (yTop + line.baseline);

    if (p.shade) {
      page.drawRectangle({ x: x + (p.shadeLeft ?? 0), y: pageHeight - (yTop + line.height), width: width - (p.shadeLeft ?? 0), height: line.height, color: hexToRgb(p.shade) });
    }
    if (p.quote) {
      page.drawRectangle({ x: x + Math.max((p.indentLeft ?? 0) - 10, 0), y: pageHeight - (yTop + line.height), width: 2, height: line.height, color: hexToRgb("BBBBBB") });
    }
    if (line.marker) {
      const { marker } = line;
      page.drawText(marker.text, { x: x + marker.x, y: baseY, size: marker.size, font: marker.font, color: hexToRgb(marker.color) });
    }

    let segment = null;
    let cursor = at;
    const flush = () => {
      if (!segment) return;
      const { text, style, font, from, to } = segment;
      const width = to - from;
      const y = baseY + style.rise;
      if (style.bg) page.drawRectangle({ x: from, y: y - style.size * 0.22, width, height: style.size * 1.15, color: hexToRgb(style.bg) });
      if (text.trim() !== "") page.drawText(text, { x: from, y, size: style.size, font, color: hexToRgb(style.color) });
      if (style.underline) page.drawLine({ start: { x: from, y: y - style.size * 0.12 }, end: { x: to, y: y - style.size * 0.12 }, thickness: Math.max(style.size * 0.06, 0.4), color: hexToRgb(style.color) });
      if (style.strike) page.drawLine({ start: { x: from, y: y + style.size * 0.28 }, end: { x: to, y: y + style.size * 0.28 }, thickness: Math.max(style.size * 0.06, 0.4), color: hexToRgb(style.color) });
      if (style.link && /^(https?:|mailto:)/i.test(style.link)) this.link(page, [from, y - style.size * 0.25, to, y + style.size * 0.95], style.link);
      segment = null;
    };
    for (const atom of line.atoms) {
      const advance = atom.width + (atom.kind === "space" ? stretch : 0);
      const same = segment && segment.style === atom.style && segment.fontKey === atom.fontKey && !stretch;
      if (same) {
        segment.text += atom.text;
        segment.to = cursor + advance;
      } else {
        flush();
        segment = { text: atom.text, style: atom.style, font: atom.font, fontKey: atom.fontKey, from: cursor, to: cursor + advance };
      }
      cursor += advance;
    }
    flush();
  }

  link(page, rect, url) {
    try {
      const { context } = this.pdf;
      const annotation = context.register(
        context.obj({ Type: "Annot", Subtype: "Link", Rect: rect, Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(url) } }),
      );
      page.node.addAnnot(annotation);
    } catch {
      // A link that cannot be written is left as plain text.
    }
  }

  /** An embedded picture, or null when its format cannot be turned into a PDF image. */
  async picture(block) {
    try {
      let { data, mime } = block;
      if (!/^image\/(png|jpeg|jpg)$/.test(mime)) {
        const converted = await toPng(data, mime);
        if (!converted) throw new Error("unsupported");
        data = converted;
        mime = "image/png";
      }
      return mime === "image/png" ? await this.pdf.embedPng(data) : await this.pdf.embedJpg(data);
    } catch {
      this.skippedPictures++;
      return null;
    }
  }
}

/** A picture the browser can draw, as PNG bytes. Only works in a page, not in a test. */
async function toPng(data, mime) {
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") return null;
  const bitmap = await createImageBitmap(new Blob([data], { type: mime }));
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d").drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
}

function families(blocks, found = new Set()) {
  for (const block of blocks) {
    if (block.type === "p") {
      if (block.family) found.add(block.family);
      for (const run of block.runs ?? []) if (run.family) found.add(run.family);
    } else if (block.type === "table") {
      for (const row of block.rows) for (const cell of row.cells) families(cell.blocks, found);
    }
  }
  return found;
}

const CELL_X = 4;
const CELL_Y = 3;

/** Writes a flowing document (text, lists, tables and pictures) as a PDF. */
export async function renderFlow(doc) {
  const writer = await Writer.create({ defaultSize: doc.defaultSize ?? 11, families: families(doc.blocks) });
  const margins = { ...A4, ...(doc.page ?? {}) };
  const contentWidth = margins.width - margins.left - margins.right;
  const bottom = margins.height - margins.bottom;
  const state = { page: null, y: 0 };

  const newPage = () => {
    state.page = writer.pdf.addPage([margins.width, margins.height]);
    state.y = margins.top;
  };
  newPage();
  const atTop = () => state.y <= margins.top + 0.5;

  function paragraphHeight(p, width) {
    const { height } = writer.measure(p, width);
    return height + (p.before ?? 0) + (p.after ?? 0);
  }

  function drawParagraph(p, x, width) {
    if (p.pageBreakBefore && !atTop()) newPage();
    const { lines, height } = writer.measure(p, width);
    const before = atTop() ? 0 : (p.before ?? 0);
    const keep = p.keepNext || p.heading ? 36 : 0;
    const firstTwo = lines.slice(0, 2).reduce((sum, line) => sum + line.height, 0);
    if (!atTop() && state.y + before + Math.min(height, Math.max(firstTwo, 0)) + (p.heading ? keep : 0) > bottom) newPage();
    else state.y += before;
    for (const line of lines) {
      if (state.y + line.height > bottom && !atTop()) newPage();
      writer.paintLine(state.page, margins.height, line, x, state.y, width, p);
      state.y += line.height;
    }
    state.y += p.after ?? 0;
  }

  async function drawImage(block, x, width) {
    const image = await writer.picture(block);
    if (!image) return;
    let w = block.width ?? image.width * 0.75;
    let h = block.height ?? (w * image.height) / image.width;
    const scale = Math.min(1, width / w, (bottom - margins.top) / h);
    w *= scale;
    h *= scale;
    if (state.y + h > bottom && !atTop()) newPage();
    const gap = width - w;
    const at = block.align === "center" ? x + gap / 2 : block.align === "right" ? x + gap : x;
    state.page.drawImage(image, { x: at, y: margins.height - state.y - h, width: w, height: h });
    state.y += h + 6;
  }

  /** What a table cell holds, as paragraphs, so that its height can be known before it is drawn. */
  function cellParagraphs(cell) {
    const out = [];
    const walk = (blocks) => {
      for (const block of blocks) {
        if (block.type === "p") out.push(block);
        else if (block.type === "table") {
          for (const row of block.rows) {
            const text = row.cells.map((c) => c.blocks.map(plain).join(" ")).join("    ");
            if (text.trim()) out.push({ type: "p", runs: [{ text }], after: 2 });
          }
        } else if (block.type === "image") out.push({ type: "p", runs: [{ text: "[picture]", italic: true }] });
      }
    };
    walk(cell.blocks);
    return out;
  }
  const plain = (block) => (block.type === "p" ? (block.runs ?? []).map((run) => run.text ?? "").join("") : "");

  function drawTable(table, x, width) {
    const rows = table.rows.filter((row) => row.cells.length);
    if (!rows.length) return;
    // A little room above a table that follows text.
    if (!atTop()) state.y += 4;
    const columns = Math.max(...rows.map((row) => row.cells.reduce((sum, cell) => sum + (cell.span ?? 1), 0)));
    // A heading cell is bold unless the file says otherwise.
    const cells = rows.map((row) =>
      row.cells.map((cell) => ({
        cell,
        paragraphs: cellParagraphs(cell).map((p) => (cell.header && p.bold === undefined ? { ...p, bold: true } : p)),
      })),
    );

    // Column widths: what the file asks for, or what the text needs, made to fit.
    let widths;
    if (table.widths?.length >= columns) {
      widths = table.widths.slice(0, columns);
      const total = widths.reduce((a, b) => a + b, 0);
      if (total > width) widths = widths.map((w) => (w * width) / total);
    } else {
      const min = new Array(columns).fill(18);
      const max = new Array(columns).fill(18);
      cells.forEach((row) => {
        let column = 0;
        row.forEach(({ cell, paragraphs }) => {
          const span = cell.span ?? 1;
          if (span === 1) {
            for (const p of paragraphs) {
              const atoms = writer.atomize(p);
              const words = atoms.filter((atom) => atom.kind === "word").map((atom) => atom.width);
              const whole = atoms.reduce((sum, atom) => sum + (atom.kind === "br" ? 0 : atom.width), 0);
              min[column] = Math.max(min[column], (words.length ? Math.max(...words) : 0) + 2 * CELL_X + 1);
              max[column] = Math.max(max[column], whole + 2 * CELL_X + 1);
            }
          }
          column += span;
        });
      });
      const sumMax = max.reduce((a, b) => a + b, 0);
      const sumMin = min.reduce((a, b) => a + b, 0);
      if (sumMax <= width) widths = max;
      else if (sumMin >= width) widths = min.map((w) => (w * width) / sumMin);
      else {
        const grow = max.map((value, i) => value - min[i]);
        const growTotal = grow.reduce((a, b) => a + b, 0);
        widths = min.map((value, i) => value + (grow[i] * (width - sumMin)) / growTotal);
      }
    }

    const measured = cells.map((row) => {
      let column = 0;
      return row.map(({ cell, paragraphs }) => {
        const span = cell.span ?? 1;
        const w = widths.slice(column, column + span).reduce((a, b) => a + b, 0);
        const x0 = widths.slice(0, column).reduce((a, b) => a + b, 0);
        column += span;
        const laid = paragraphs.map((p) => ({ p, ...writer.measure(p, w - 2 * CELL_X) }));
        const content = laid.reduce((sum, item) => sum + item.height + (item.p.before ?? 0) + (item.p.after ?? 0), 0);
        return { cell, laid, w, x0, height: content + 2 * CELL_Y };
      });
    });
    const heights = measured.map((row) => Math.max(14, ...row.map((entry) => entry.height)));
    const headerRows = Math.min(table.headerRows ?? 0, rows.length - 1);
    const borderColor = hexToRgb("BFBFBF");

    const drawRow = (index) => {
      const top = state.y;
      for (const entry of measured[index]) {
        const left = x + entry.x0;
        const shade = entry.cell.shade ?? (entry.cell.header ? "F2F2F2" : null);
        if (shade || table.borders !== false) {
          state.page.drawRectangle({
            x: left,
            y: margins.height - top - heights[index],
            width: entry.w,
            height: heights[index],
            ...(shade ? { color: hexToRgb(shade) } : {}),
            ...(table.borders !== false ? { borderColor, borderWidth: 0.5 } : {}),
          });
        }
        let y = top + CELL_Y;
        for (const item of entry.laid) {
          y += item.p.before ?? 0;
          const paragraph = { ...item.p, align: item.p.align ?? entry.cell.align };
          for (const line of item.lines) {
            writer.paintLine(state.page, margins.height, line, left + CELL_X, y, entry.w - 2 * CELL_X, paragraph);
            y += line.height;
          }
          y += item.p.after ?? 0;
        }
      }
      state.y += heights[index];
    };

    for (let index = 0; index < rows.length; index++) {
      if (state.y + heights[index] > bottom && !atTop()) {
        newPage();
        // A long table repeats its heading rows on each page.
        if (index >= headerRows) for (let h = 0; h < headerRows; h++) drawRow(h);
      }
      drawRow(index);
    }
    state.y += 8;
  }

  let count = 0;
  for (const block of doc.blocks) {
    if (++count % 120 === 0) await new Promise((resolve) => setTimeout(resolve));
    if (block.type === "p") drawParagraph(block, margins.left, contentWidth);
    else if (block.type === "table") drawTable(block, margins.left, contentWidth);
    else if (block.type === "image") await drawImage(block, margins.left, contentWidth);
    else if (block.type === "rule") {
      if (state.y + 12 > bottom) newPage();
      state.page.drawLine({
        start: { x: margins.left, y: margins.height - state.y - 5 },
        end: { x: margins.width - margins.right, y: margins.height - state.y - 5 },
        thickness: 0.75,
        color: hexToRgb("999999"),
      });
      state.y += 12;
    } else if (block.type === "pagebreak") {
      if (!atTop()) newPage();
    }
  }

  return finish(writer, doc);
}

/** Saves the document and reports what could not be shown. */
export async function finish(writer, doc) {
  const { pdf } = writer;
  if (doc.title) pdf.setTitle(doc.title);
  pdf.setProducer("PDF minikit");
  pdf.setCreator("PDF minikit");
  const notes = [...(doc.notes ?? [])];
  if (writer.lost) {
    const sample = [...writer.lostSample].join(" ");
    notes.push(`${writer.lost} character${writer.lost === 1 ? "" : "s"} (such as ${sample}) could not be shown and appear as ?.`);
  }
  if (writer.skippedPictures) {
    notes.push(`${writer.skippedPictures} picture${writer.skippedPictures === 1 ? "" : "s"} could not be shown.`);
  }
  return { bytes: await pdf.save(), notes, pages: pdf.getPageCount() };
}

export { hexToRgb, HEADING_SIZES };
