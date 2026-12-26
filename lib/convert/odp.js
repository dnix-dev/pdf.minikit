import { element, elements, parseXml } from "./xml.js";
import { mimeOf, readPackage, resolvePath } from "./zip.js";
import { blockBuilder, colour, length, odfStyles } from "./odf.js";

/** OpenDocument presentations (.odp), as slides (see pptx.js). */

export async function odpToDoc(bytes, { title } = {}) {
  const pkg = readPackage(bytes, (name) => name === "content.xml" || name === "styles.xml" || name.startsWith("Pictures/"));
  const contentXml = pkg.text("content.xml");
  if (!contentXml) throw new Error("This is not an OpenDocument presentation.");
  const content = parseXml(contentXml);
  const stylesXml = pkg.text("styles.xml");
  const stylesRoot = stylesXml ? parseXml(stylesXml) : null;
  const body = element(element(content, "office:body"), "office:presentation");
  if (!body) throw new Error("This is not an OpenDocument presentation.");
  const ctx = odfStyles(content, stylesRoot);
  const builder = blockBuilder(ctx, pkg, { defaultSize: 18 });

  // Slide sizes come from the page layouts, found through the master pages.
  const layouts = new Map();
  for (const root of [stylesRoot, content]) {
    for (const layout of elements(element(root, "office:automatic-styles"), "style:page-layout")) {
      const p = element(layout, "style:page-layout-properties")?.attrs;
      if (p) layouts.set(layout.attrs["style:name"], p);
    }
  }
  const masters = new Map();
  for (const master of elements(element(stylesRoot, "office:master-styles"), "style:master-page")) masters.set(master.attrs["style:name"], master);

  const background = (props) => {
    if (props["draw:fill"] === "solid") return colour(props["draw:fill-color"]) ?? null;
    return null;
  };
  const fillOf = (props) => (props["draw:fill"] === "solid" ? colour(props["draw:fill-color"]) ?? null : null);
  const lineOf = (props) => (props["draw:stroke"] === "solid" ? colour(props["svg:stroke-color"]) ?? "000000" : null);

  const slides = [];
  let skipped = 0;
  for (const page of elements(body, "draw:page")) {
    const master = masters.get(page.attrs["draw:master-page-name"]);
    const layout = layouts.get(master?.attrs["style:page-layout-name"]) ?? {};
    const width = length(layout["fo:page-width"]) || 793.7;
    const height = length(layout["fo:page-height"]) || 446.5;
    const slide = {
      width,
      height,
      background: background(ctx.merged(page.attrs["draw:style-name"], "page")) ?? background(ctx.merged(master?.attrs["draw:style-name"], "page")) ?? "FFFFFF",
      items: [],
    };

    const boxOf = (node) => {
      const w = length(node.attrs["svg:width"]);
      const h = length(node.attrs["svg:height"]);
      const x = length(node.attrs["svg:x"]);
      const y = length(node.attrs["svg:y"]);
      return w && h && x != null && y != null ? { x, y, w, h } : null;
    };
    const propsOf = (node) => ({
      ...ctx.merged(node.attrs["presentation:style-name"], "graphic"),
      ...ctx.merged(node.attrs["draw:style-name"], "graphic"),
    });
    const textItem = (node, box, props) => {
      const blocks = [];
      builder.contentBlocks(node, blocks);
      const paragraphs = blocks.filter((b) => b.type === "p");
      if (!paragraphs.some((p) => p.runs.some((r) => (r.text ?? "").trim()))) return null;
      const align = { top: "t", middle: "ctr", bottom: "b" }[props["draw:textarea-vertical-align"]] ?? "t";
      const pad = (name, fallback) => length(props[name] ?? props["fo:padding"]) ?? fallback;
      return {
        type: "text",
        ...box,
        paragraphs,
        anchor: align,
        inset: { l: pad("fo:padding-left", 7.2), t: pad("fo:padding-top", 3.6), r: pad("fo:padding-right", 7.2), b: pad("fo:padding-bottom", 3.6) },
        shrink: true,
      };
    };

    const walk = (parent) => {
      for (const node of elements(parent)) {
        const box = boxOf(node);
        if (node.name === "draw:g") walk(node);
        else if (node.name === "draw:frame") {
          if (!box) continue;
          const props = propsOf(node);
          const image = element(node, "draw:image");
          const textBox = element(node, "draw:text-box");
          const tbl = element(node, "table:table");
          if (image) {
            const href = image.attrs["xlink:href"];
            const data = href && !/^[a-z]+:/i.test(href) ? pkg.bytes(resolvePath("content.xml", href)) : null;
            if (data) slide.items.push({ type: "image", ...box, data, mime: mimeOf(href) });
            else skipped++;
          } else if (textBox) {
            const fill = fillOf(props);
            if (fill) slide.items.push({ type: "shape", ...box, shape: "rect", fill, line: null, lineWidth: 0 });
            const item = textItem(textBox, box, props);
            if (item) slide.items.push(item);
          } else if (tbl) {
            const made = builder.table(tbl, [], { raw: true });
            const columns = made.widths?.length ? made.widths : Array.from({ length: Math.max(...made.rows.map((r) => r.cells.length), 1) }, () => box.w / Math.max(...made.rows.map((r) => r.cells.length), 1));
            slide.items.push({
              type: "table",
              ...box,
              cols: columns,
              rows: made.rows.map((row) => ({
                height: row.height,
                cells: row.cells.map((cell) => ({ span: cell.span, shade: cell.shade, paragraphs: cell.blocks.filter((b) => b.type === "p") })),
              })),
            });
          } else skipped++;
        } else if (/^draw:(rect|ellipse|circle|custom-shape|polygon|path|line|connector)$/.test(node.name)) {
          if (!box) continue;
          const props = propsOf(node);
          const fill = fillOf(props);
          const line = lineOf(props);
          if (fill || line) {
            slide.items.push({
              type: "shape",
              ...box,
              shape: /ellipse|circle/.test(node.name) ? "ellipse" : "rect",
              fill,
              line,
              lineWidth: length(props["svg:stroke-width"]) || 0.75,
            });
          }
          const item = textItem(node, box, props);
          if (item) slide.items.push(item);
        }
      }
    };
    walk(page);
    slides.push(slide);
  }
  const notes = [];
  if (skipped) notes.push(`${skipped} chart${skipped === 1 ? "" : "s"}, diagram${skipped === 1 ? "" : "s"} or picture${skipped === 1 ? "" : "s"} could not be shown.`);
  return { kind: "slides", slides, title, notes };
}
