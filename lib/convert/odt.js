import { element, elements, parseXml } from "./xml.js";
import { readPackage } from "./zip.js";
import { blockBuilder, length, odfStyles } from "./odf.js";

/** OpenDocument text (.odt). */
export async function odtToDoc(bytes, { title } = {}) {
  const pkg = readPackage(bytes, (name) => name === "content.xml" || name === "styles.xml" || name.startsWith("Pictures/"));
  const contentXml = pkg.text("content.xml");
  if (!contentXml) throw new Error("This is not an OpenDocument text file.");
  const content = parseXml(contentXml);
  const stylesXml = pkg.text("styles.xml");
  const stylesRoot = stylesXml ? parseXml(stylesXml) : null;
  const body = element(element(content, "office:body"), "office:text");
  if (!body) throw new Error("This is not an OpenDocument text file.");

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
  blockBuilder(odfStyles(content, stylesRoot), pkg, { defaultSize: 11 }).contentBlocks(body, blocks);
  return { blocks, page, title, notes: [] };
}
