import { element, elements, parseXml } from "./xml.js";
import { mimeOf, readPackage, resolvePath } from "./zip.js";

/**
 * PowerPoint decks: every slide becomes a page of the slide's own size, with each text box, shape,
 * picture and table put where the file puts it. The result is `{ slides: [{ width, height,
 * background, items }], notes }`, in points; items are drawn in order.
 */

const EMU = 12700;
const SERIF = /times|georgia|garamond|cambria|palatino|book antiqua|century|baskerville|constantia|minion/i;
const MONO = /courier|consolas|mono|lucida console|menlo|monaco/i;
const family = (name) => (!name ? undefined : MONO.test(name) ? "mono" : SERIF.test(name) ? "serif" : "sans");
const attr = (node, name) => node?.attrs[name];
const number = (value) => (value === undefined ? undefined : Number(value));

function toHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function fromHsl([h, s, l]) {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}
const hexOf = (rgb) => rgb.map((n) => Math.round(Math.min(Math.max(n, 0), 255)).toString(16).padStart(2, "0")).join("").toUpperCase();
const rgbOf = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));

export async function pptxToDoc(bytes, { title } = {}) {
  const pkg = readPackage(bytes, (name) => /^ppt\/(presentation|slides\/slide\d+|slideLayouts\/slideLayout\d+|slideMasters\/slideMaster\d+|theme\/theme\d+)\.xml$/.test(name) || /^ppt\/(_rels\/presentation|slides\/_rels\/slide\d+|slideLayouts\/_rels\/slideLayout\d+|slideMasters\/_rels\/slideMaster\d+)\.xml\.rels$/.test(name) || name.startsWith("ppt/media/"));
  const presentationXml = pkg.text("ppt/presentation.xml");
  if (!presentationXml) throw new Error("This is not a PowerPoint file.");
  const presentation = parseXml(presentationXml);
  const size = element(presentation, "p:sldSz");
  const width = (number(attr(size, "cx")) ?? 9144000) / EMU;
  const height = (number(attr(size, "cy")) ?? 6858000) / EMU;

  const relsOf = (path) => {
    const dir = path.split("/").slice(0, -1).join("/");
    const file = path.split("/").pop();
    const xml = pkg.text(`${dir}/_rels/${file}.rels`);
    const map = new Map();
    if (xml) for (const rel of elements(parseXml(xml), "Relationship")) map.set(rel.attrs.Id, { type: rel.attrs.Type, path: resolvePath(path, rel.attrs.Target), external: rel.attrs.TargetMode === "External" });
    return map;
  };
  const cache = new Map();
  const load = (path) => {
    if (!cache.has(path)) cache.set(path, pkg.text(path) ? parseXml(pkg.text(path)) : null);
    return cache.get(path);
  };

  // The theme's colours and fonts, and which of them the master calls text and background.
  const themePath = [...pkg.names()].find((n) => /^ppt\/theme\/theme\d+\.xml$/.test(n));
  const theme = themePath ? load(themePath) : null;
  const palette = {};
  const scheme = element(element(theme, "a:themeElements"), "a:clrScheme");
  for (const colour of elements(scheme)) {
    const inner = elements(colour)[0];
    palette[colour.name.replace("a:", "")] = (inner?.attrs.val && inner.name === "a:srgbClr" ? inner.attrs.val : inner?.attrs.lastClr ?? "000000").toUpperCase();
  }
  const fonts = element(element(theme, "a:themeElements"), "a:fontScheme");
  const themeFont = (name) => {
    if (name === "+mj-lt") return element(element(fonts, "a:majorFont"), "a:latin")?.attrs.typeface;
    if (name === "+mn-lt") return element(element(fonts, "a:minorFont"), "a:latin")?.attrs.typeface;
    return name;
  };
  const masterPaths = [...pkg.names()].filter((n) => /^ppt\/slideMasters\/slideMaster\d+\.xml$/.test(n));
  const clrMap = element(load(masterPaths[0]), "p:clrMap")?.attrs ?? { bg1: "lt1", tx1: "dk1", bg2: "lt2", tx2: "dk2" };

  /** A colour element (srgbClr, schemeClr ...) as RRGGBB, or null. */
  function colourOf(node) {
    const inner = elements(node).find((c) => /^a:(srgbClr|schemeClr|sysClr|prstClr)$/.test(c.name));
    if (!inner) return null;
    let hex;
    if (inner.name === "a:srgbClr") hex = inner.attrs.val;
    else if (inner.name === "a:sysClr") hex = inner.attrs.lastClr ?? "000000";
    else if (inner.name === "a:prstClr") hex = { black: "000000", white: "FFFFFF", red: "FF0000", blue: "0000FF", green: "00FF00" }[inner.attrs.val] ?? "000000";
    else {
      const key = inner.attrs.val;
      hex = palette[clrMap[key] ?? key] ?? palette[key] ?? (key === "phClr" ? null : "000000");
    }
    if (!hex) return null;
    let hsl = toHsl(rgbOf(hex.toUpperCase()));
    for (const mod of elements(inner)) {
      const v = number(mod.attrs.val) / 100000;
      if (mod.name === "a:lumMod") hsl[2] = Math.min(hsl[2] * v, 1);
      else if (mod.name === "a:lumOff") hsl[2] = Math.min(hsl[2] + v, 1);
      else if (mod.name === "a:tint") hsl[2] = hsl[2] + (1 - hsl[2]) * (1 - v);
      else if (mod.name === "a:shade") hsl[2] = hsl[2] * v;
    }
    return hexOf(fromHsl(hsl));
  }
  const fillOf = (spPr) => {
    if (!spPr) return undefined;
    if (element(spPr, "a:noFill")) return null;
    const solid = element(spPr, "a:solidFill");
    return solid ? colourOf(solid) : undefined;
  };

  const notes = [];
  let skippedGraphics = 0;
  const slides = [];
  const order = elements(element(presentation, "p:sldIdLst"), "p:sldId");
  const presentationRels = relsOf("ppt/presentation.xml");

  /** The position (in points) of a shape: its own, or the placeholder's in the layout or master. */
  function placeholderOf(node) {
    const ph = element(element(element(node, "p:nvSpPr"), "p:nvPr"), "p:ph");
    return ph ? { type: ph.attrs.type ?? "body", idx: ph.attrs.idx } : null;
  }
  const findPlaceholder = (root, ph) => {
    if (!root || !ph) return null;
    const tree = element(element(root, "p:cSld"), "p:spTree");
    const shapes = elements(tree, "p:sp");
    const isTitle = (t) => t === "title" || t === "ctrTitle";
    return (
      shapes.find((s) => { const p = placeholderOf(s); return p && ph.idx !== undefined && p.idx === ph.idx; }) ??
      shapes.find((s) => { const p = placeholderOf(s); return p && (p.type === ph.type || (isTitle(p.type) && isTitle(ph.type))) && !(ph.idx !== undefined && p.idx !== undefined && p.idx !== ph.idx); }) ??
      null
    );
  };

  for (const entry of order) {
    const slidePath = presentationRels.get(entry.attrs["r:id"])?.path;
    const root = slidePath && load(slidePath);
    if (!root || root.attrs.show === "0") continue;
    const rels = relsOf(slidePath);
    const layoutPath = [...rels.values()].find((r) => /slideLayout$/.test(r.type))?.path;
    const layout = layoutPath ? load(layoutPath) : null;
    const layoutRels = layoutPath ? relsOf(layoutPath) : new Map();
    const masterPath = [...layoutRels.values()].find((r) => /slideMaster$/.test(r.type))?.path;
    const master = masterPath ? load(masterPath) : load(masterPaths[0]);
    const txStyles = element(master, "p:txStyles");

    const slide = { width, height, background: null, items: [] };
    const bgOf = (r) => {
      const bgPr = element(element(element(r, "p:cSld"), "p:bg"), "p:bgPr");
      return bgPr ? fillOf(bgPr) : undefined;
    };
    slide.background = bgOf(root) ?? bgOf(layout) ?? bgOf(master) ?? null;

    /** What a paragraph level gets from the placeholder, layout and master, lowest priority first. */
    function levelStyle(sourceShapes, ph, level) {
      const out = { run: {}, para: {} };
      const apply = (lvl) => {
        if (!lvl) return;
        Object.assign(out.para, lvl.attrs);
        const defRPr = element(lvl, "a:defRPr");
        if (defRPr) {
          if (defRPr.attrs.sz) out.run.sz = number(defRPr.attrs.sz);
          if (defRPr.attrs.b !== undefined) out.run.b = defRPr.attrs.b === "1";
          if (defRPr.attrs.i !== undefined) out.run.i = defRPr.attrs.i === "1";
          const colour = element(defRPr, "a:solidFill");
          if (colour) out.run.color = colourOf(colour);
          const latin = element(defRPr, "a:latin");
          if (latin) out.run.font = themeFont(latin.attrs.typeface);
        }
        for (const key of ["a:buChar", "a:buAutoNum", "a:buNone"]) {
          const bullet = element(lvl, key);
          if (bullet) out.para.bullet = { kind: key, ...bullet.attrs };
        }
        const before = element(element(lvl, "a:spcBef"), "a:spcPts");
        if (before) out.para.spcBefPts = number(before.attrs.val) / 100;
        const after = element(element(lvl, "a:spcAft"), "a:spcPts");
        if (after) out.para.spcAftPts = number(after.attrs.val) / 100;
        const line = element(element(lvl, "a:lnSpc"), "a:spcPct");
        if (line) out.para.lnPct = number(line.attrs.val) / 100000;
      };
      const kind = ph ? (ph.type === "title" || ph.type === "ctrTitle" ? "p:titleStyle" : "p:bodyStyle") : "p:otherStyle";
      apply(element(element(txStyles, kind), `a:lvl${level + 1}pPr`));
      for (const shape of sourceShapes) {
        apply(element(element(element(shape, "p:txBody"), "a:lstStyle"), `a:lvl${level + 1}pPr`));
      }
      return out;
    }

    function textBox(node, transform, shapeBox) {
      const ph = placeholderOf(node);
      const layoutShape = findPlaceholder(layout, ph);
      const masterShape = findPlaceholder(master, ph);
      const chainShapes = [masterShape, layoutShape, node].filter(Boolean);
      const body = element(node, "p:txBody");
      if (!body) return null;
      const bodyPr = element(body, "a:bodyPr");
      const layoutBodyPr = element(element(layoutShape, "p:txBody"), "a:bodyPr");
      const masterBodyPr = element(element(masterShape, "p:txBody"), "a:bodyPr");
      const pick = (name) => attr(bodyPr, name) ?? attr(layoutBodyPr, name) ?? attr(masterBodyPr, name);
      const fit = element(bodyPr, "a:normAutofit") ?? element(layoutBodyPr, "a:normAutofit");
      const scale = fit?.attrs.fontScale ? number(fit.attrs.fontScale) / 100000 : 1;
      const counters = [];
      const paragraphs = [];
      for (const para of elements(body, "a:p")) {
        const pPr = element(para, "a:pPr");
        const level = number(attr(pPr, "lvl")) ?? 0;
        const inherited = levelStyle(chainShapes, ph, level);
        const own = { ...inherited.para, ...(pPr?.attrs ?? {}) };
        const bulletNode = ["a:buChar", "a:buAutoNum", "a:buNone"].map((k) => element(pPr, k)).find(Boolean);
        const bullet = bulletNode ? { kind: bulletNode.name, ...bulletNode.attrs } : inherited.para.bullet;
        const baseRun = { ...inherited.run };
        const endSize = number(attr(element(para, "a:endParaRPr"), "sz"));
        const runs = [];
        for (const child of para.children) {
          if (typeof child === "string") continue;
          if (child.name === "a:br") runs.push({ br: true });
          else if (child.name === "a:r" || child.name === "a:fld") {
            const rPr = element(child, "a:rPr");
            const text = element(child, "a:t")?.children.join("") ?? "";
            const colour = element(rPr, "a:solidFill");
            const latin = element(rPr, "a:latin");
            const size = number(attr(rPr, "sz")) ?? baseRun.sz;
            const bold = attr(rPr, "b") !== undefined ? attr(rPr, "b") === "1" : baseRun.b;
            const italic = attr(rPr, "i") !== undefined ? attr(rPr, "i") === "1" : baseRun.i;
            const fontName = latin ? themeFont(latin.attrs.typeface) : baseRun.font;
            const link = element(rPr, "a:hlinkClick");
            runs.push({
              text,
              ...(size ? { size: (size / 100) * scale } : {}),
              ...(bold ? { bold: true } : {}),
              ...(italic ? { italic: true } : {}),
              ...(attr(rPr, "u") && attr(rPr, "u") !== "none" ? { underline: true } : {}),
              ...(attr(rPr, "strike") && attr(rPr, "strike") !== "noStrike" ? { strike: true } : {}),
              ...(colour ? { color: colourOf(colour) } : baseRun.color ? { color: baseRun.color } : {}),
              ...(family(fontName) && family(fontName) !== "sans" ? { family: family(fontName) } : {}),
              ...(attr(rPr, "baseline") && number(attr(rPr, "baseline")) > 0 ? { sup: true } : attr(rPr, "baseline") && number(attr(rPr, "baseline")) < 0 ? { sub: true } : {}),
              ...(link && rels.get(link.attrs["r:id"])?.external ? { link: rels.get(link.attrs["r:id"]).path } : {}),
            });
          }
        }
        const size = ((endSize ?? baseRun.sz ?? 1800) / 100) * scale;
        const left = (number(own.marL) ?? 0) / EMU;
        const indent = (number(own.indent) ?? 0) / EMU;
        let marker;
        if (bullet && bullet.kind !== "a:buNone" && runs.some((r) => (r.text ?? "").trim())) {
          counters[level] = (counters[level] ?? 0) + 1;
          counters.length = level + 1;
          if (bullet.kind === "a:buChar") marker = bullet.char && /^[\u2022\u2013\u2014\u00b7\-*]$/.test(bullet.char) ? bullet.char : "\u2022";
          else {
            const n = counters[level];
            const type = bullet.type ?? "arabicPeriod";
            const text = /alphaLc/.test(type) ? String.fromCharCode(96 + ((n - 1) % 26) + 1) : /alphaUc/.test(type) ? String.fromCharCode(64 + ((n - 1) % 26) + 1) : /romanLc/.test(type) ? roman(n).toLowerCase() : /romanUc/.test(type) ? roman(n) : String(n);
            marker = /ParenBoth/.test(type) ? `(${text})` : /Paren/.test(type) ? `${text})` : `${text}.`;
          }
        } else if (!(bullet && bullet.kind !== "a:buNone")) counters.length = 0;
        paragraphs.push({
          type: "p",
          runs,
          size,
          align: { ctr: "center", r: "right", just: "justify" }[own.algn] ?? "left",
          indentLeft: marker ? Math.max(left, 14) : left,
          indentFirst: marker ? (indent < 0 ? indent : -14) : indent,
          before: ((own.spcBefPts ?? 0) * scale) || 0,
          after: ((own.spcAftPts ?? 0) * scale) || 0,
          ...(own.lnPct ? { lineHeight: Math.min(Math.max(own.lnPct, 0.7), 2) } : {}),
          ...(marker ? { marker, markerColor: baseRun.color } : {}),
        });
      }
      if (!paragraphs.some((p) => p.runs.some((r) => (r.text ?? "").trim()))) return null;
      return {
        type: "text",
        ...shapeBox,
        paragraphs,
        anchor: pick("anchor") ?? "t",
        inset: {
          l: (number(pick("lIns")) ?? 91440) / EMU,
          t: (number(pick("tIns")) ?? 45720) / EMU,
          r: (number(pick("rIns")) ?? 91440) / EMU,
          b: (number(pick("bIns")) ?? 45720) / EMU,
        },
        shrink: Boolean(fit),
      };
    }

    /** x, y, width and height of a shape in points, after the groups around it. */
    function boxOf(xfrm, transform) {
      const off = element(xfrm, "a:off");
      const ext = element(xfrm, "a:ext");
      if (!off || !ext) return null;
      const x = number(off.attrs.x) / EMU;
      const y = number(off.attrs.y) / EMU;
      const w = number(ext.attrs.cx) / EMU;
      const h = number(ext.attrs.cy) / EMU;
      return { x: transform.x + x * transform.sx, y: transform.y + y * transform.sy, w: w * transform.sx, h: h * transform.sy };
    }
    const inheritedBox = (node, transform) => {
      const ph = placeholderOf(node);
      for (const source of [findPlaceholder(layout, ph), findPlaceholder(master, ph)]) {
        const box = boxOf(element(element(source, "p:spPr"), "a:xfrm"), transform);
        if (box) return box;
      }
      return null;
    };

    function walk(parent, transform) {
      for (const node of elements(parent)) {
        if (node.name === "p:grpSp") {
          const xfrm = element(element(node, "p:grpSpPr"), "a:xfrm");
          const off = element(xfrm, "a:off"), ext = element(xfrm, "a:ext"), chOff = element(xfrm, "a:chOff"), chExt = element(xfrm, "a:chExt");
          if (off && ext && chOff && chExt && number(chExt.attrs.cx) && number(chExt.attrs.cy)) {
            const sx = (number(ext.attrs.cx) / number(chExt.attrs.cx)) * transform.sx;
            const sy = (number(ext.attrs.cy) / number(chExt.attrs.cy)) * transform.sy;
            const inner = {
              sx, sy,
              x: transform.x + (number(off.attrs.x) / EMU) * transform.sx - (number(chOff.attrs.x) / EMU) * sx,
              y: transform.y + (number(off.attrs.y) / EMU) * transform.sy - (number(chOff.attrs.y) / EMU) * sy,
            };
            walk(node, inner);
          } else walk(node, transform);
        } else if (node.name === "p:sp") {
          const spPr = element(node, "p:spPr");
          const box = boxOf(element(spPr, "a:xfrm"), transform) ?? inheritedBox(node, transform);
          if (!box) continue;
          const geometry = element(spPr, "a:prstGeom")?.attrs.prst;
          const fill = fillOf(spPr);
          const line = element(spPr, "a:ln");
          const lineColour = line && !element(line, "a:noFill") ? colourOf(element(line, "a:solidFill")) : null;
          if (fill || lineColour) {
            slide.items.push({ type: "shape", ...box, shape: /ellipse|oval/i.test(geometry ?? "") ? "ellipse" : "rect", fill: fill ?? null, line: lineColour, lineWidth: line ? (number(line.attrs.w) ?? 9525) / EMU : 0.75 });
          }
          const text = textBox(node, transform, box);
          if (text) slide.items.push(text);
        } else if (node.name === "p:pic") {
          const box = boxOf(element(element(node, "p:spPr"), "a:xfrm"), transform);
          const embed = element(element(node, "p:blipFill"), "a:blip")?.attrs["r:embed"];
          const path = embed && rels.get(embed)?.path;
          const data = path && pkg.bytes(path);
          if (box && data) slide.items.push({ type: "image", ...box, data, mime: mimeOf(path) });
          else if (box) skippedGraphics++;
        } else if (node.name === "p:graphicFrame") {
          const box = boxOf(element(node, "p:xfrm"), transform);
          const tbl = element(element(element(node, "a:graphic"), "a:graphicData"), "a:tbl");
          if (!box) continue;
          if (!tbl) {
            skippedGraphics++;
            continue;
          }
          const cols = elements(element(tbl, "a:tblGrid"), "a:gridCol").map((c) => (number(c.attrs.w) / EMU) * transform.sx);
          const rows = elements(tbl, "a:tr").map((tr) => ({
            height: (number(tr.attrs.h) / EMU) * transform.sy,
            cells: elements(tr, "a:tc").filter((tc) => tc.attrs.hMerge !== "1" && tc.attrs.vMerge !== "1").map((tc) => {
              const tcPr = element(tc, "a:tcPr");
              const fill = fillOf(tcPr);
              const paragraphs = elements(element(tc, "a:txBody"), "a:p").map((para) => {
                const runs = elements(para)
                  .filter((c) => c.name === "a:r" || c.name === "a:fld")
                  .map((r) => {
                    const rPr = element(r, "a:rPr");
                    const colour = element(rPr, "a:solidFill");
                    return {
                      text: element(r, "a:t")?.children.join("") ?? "",
                      size: (number(attr(rPr, "sz")) ?? 1400) / 100,
                      ...(attr(rPr, "b") === "1" ? { bold: true } : {}),
                      ...(attr(rPr, "i") === "1" ? { italic: true } : {}),
                      ...(colour ? { color: colourOf(colour) } : {}),
                    };
                  });
                return { type: "p", runs, size: runs[0]?.size ?? 14, align: { ctr: "center", r: "right" }[element(para, "a:pPr")?.attrs.algn] ?? "left" };
              });
              return { span: Number(tc.attrs.gridSpan ?? 1), shade: fill ?? undefined, paragraphs };
            }),
          }));
          slide.items.push({ type: "table", ...box, cols, rows });
        }
      }
    }
    walk(element(element(root, "p:cSld"), "p:spTree"), { x: 0, y: 0, sx: 1, sy: 1 });
    slides.push(slide);
  }
  if (skippedGraphics) notes.push(`${skippedGraphics} chart${skippedGraphics === 1 ? "" : "s"}, diagram${skippedGraphics === 1 ? "" : "s"} or picture${skippedGraphics === 1 ? "" : "s"} could not be shown.`);
  return { kind: "slides", slides, title, notes };
}

function roman(n) {
  const table = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let out = "";
  for (const [value, text] of table) while (n >= value) { out += text; n -= value; }
  return out;
}
