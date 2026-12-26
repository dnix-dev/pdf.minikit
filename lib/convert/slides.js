import { Writer, finish, hexToRgb } from "./writer.js";

/** Writes slides (see pptx.js) as pages the size of each slide. */

const scaled = (p, s) => ({
  ...p,
  size: (p.size ?? 14) * s,
  before: (p.before ?? 0) * s,
  after: (p.after ?? 0) * s,
  indentLeft: (p.indentLeft ?? 0) * s,
  indentFirst: (p.indentFirst ?? 0) * s,
  runs: p.runs.map((run) => (run.size ? { ...run, size: run.size * s } : run)),
});

export async function renderSlides(doc) {
  const writer = await Writer.create({ defaultSize: 18, families: ["serif", "mono"] });
  const { pdf } = writer;
  if (!doc.slides.length) pdf.addPage([720, 405]);

  for (const slide of doc.slides) {
    const page = pdf.addPage([slide.width, slide.height]);
    const H = slide.height;
    if (slide.background && slide.background !== "FFFFFF") {
      page.drawRectangle({ x: 0, y: 0, width: slide.width, height: H, color: hexToRgb(slide.background) });
    }
    for (const item of slide.items) {
      if (item.w <= 0 || item.h <= 0) continue;
      if (item.type === "shape") {
        if (item.shape === "ellipse") {
          page.drawEllipse({
            x: item.x + item.w / 2, y: H - item.y - item.h / 2, xScale: item.w / 2, yScale: item.h / 2,
            ...(item.fill ? { color: hexToRgb(item.fill) } : {}),
            ...(item.line ? { borderColor: hexToRgb(item.line), borderWidth: item.lineWidth } : {}),
          });
        } else {
          page.drawRectangle({
            x: item.x, y: H - item.y - item.h, width: item.w, height: item.h,
            ...(item.fill ? { color: hexToRgb(item.fill) } : {}),
            ...(item.line ? { borderColor: hexToRgb(item.line), borderWidth: item.lineWidth } : {}),
          });
        }
      } else if (item.type === "image") {
        const image = await writer.picture(item);
        if (image) page.drawImage(image, { x: item.x, y: H - item.y - item.h, width: item.w, height: item.h });
      } else if (item.type === "text") {
        const width = Math.max(item.w - item.inset.l - item.inset.r, 10);
        const room = Math.max(item.h - item.inset.t - item.inset.b, 10);
        let factor = 1;
        let laid = item.paragraphs.map((p) => ({ p, ...writer.measure(p, width) }));
        const total = (list) => list.reduce((sum, e) => sum + e.height + (e.p.before ?? 0) + (e.p.after ?? 0), 0);
        // Text that does not fit its box shrinks to it, as PowerPoint does for boxes set to fit.
        for (let attempt = 0; attempt < 6 && total(laid) > room * 1.02 && item.shrink; attempt++) {
          factor *= Math.max(Math.min(room / total(laid), 0.92), 0.6);
          laid = item.paragraphs.map((p) => {
            const q = scaled(p, factor);
            return { p: q, ...writer.measure(q, width) };
          });
        }
        const used = total(laid);
        let y = item.anchor === "ctr" ? (room - used) / 2 : item.anchor === "b" ? room - used : 0;
        y = item.y + item.inset.t + Math.max(y, item.anchor === "t" ? 0 : -Infinity);
        for (const entry of laid) {
          y += entry.p.before ?? 0;
          for (const line of entry.lines) {
            writer.paintLine(page, H, line, item.x + item.inset.l, y, width, entry.p);
            y += line.height;
          }
          y += entry.p.after ?? 0;
        }
      } else if (item.type === "table") {
        const columns = item.cols.length ? item.cols : [item.w];
        let y = item.y;
        for (const row of item.rows) {
          let column = 0;
          const laid = row.cells.map((cell) => {
            const span = cell.span ?? 1;
            const w = columns.slice(column, column + span).reduce((a, b) => a + b, 0);
            const x = item.x + columns.slice(0, column).reduce((a, b) => a + b, 0);
            column += span;
            const paragraphs = cell.paragraphs.map((p) => ({ p, ...writer.measure(p, Math.max(w - 8, 10)) }));
            return { cell, w, x, paragraphs, height: paragraphs.reduce((sum, e) => sum + e.height + (e.p.after ?? 0), 0) + 6 };
          });
          const height = Math.max(row.height || 0, ...laid.map((c) => c.height));
          for (const entry of laid) {
            page.drawRectangle({
              x: entry.x, y: H - y - height, width: entry.w, height,
              ...(entry.cell.shade ? { color: hexToRgb(entry.cell.shade) } : {}),
              borderColor: hexToRgb("BFBFBF"), borderWidth: 0.5,
            });
            let cy = y + 3;
            for (const para of entry.paragraphs) {
              for (const line of para.lines) {
                writer.paintLine(page, H, line, entry.x + 4, cy, Math.max(entry.w - 8, 10), para.p);
                cy += line.height;
              }
              cy += para.p.after ?? 0;
            }
          }
          y += height;
        }
      }
    }
  }
  return finish(writer, doc);
}
