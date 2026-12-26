import { element, elements, parseXml, textOf } from "./xml.js";
import { readPackage } from "./zip.js";
import { odfStyles } from "./odf.js";
import { sheetBlocks, sheetPage } from "./sheet.js";

/** OpenDocument spreadsheets (.ods): each visible sheet is a table, as in xlsx.js. */

const MAX_ROWS = 40000;

/** What a cell shows: its text as formatted, or else its value. */
function cellText(cell) {
  const paragraphs = elements(cell, "text:p");
  if (paragraphs.length) return paragraphs.map((p) => textOf(p)).join("\n");
  const a = cell.attrs;
  if (a["office:string-value"] != null) return a["office:string-value"];
  if (a["office:boolean-value"] != null) return a["office:boolean-value"] === "true" ? "TRUE" : "FALSE";
  return a["office:value"] ?? a["office:date-value"] ?? a["office:time-value"] ?? "";
}

export async function odsToDoc(bytes, { title } = {}) {
  const pkg = readPackage(bytes, (name) => name === "content.xml" || name === "styles.xml");
  const contentXml = pkg.text("content.xml");
  if (!contentXml) throw new Error("This is not an OpenDocument spreadsheet.");
  const content = parseXml(contentXml);
  const body = element(element(content, "office:body"), "office:spreadsheet");
  if (!body) throw new Error("This is not an OpenDocument spreadsheet.");
  const { styles } = odfStyles(content, null);

  const blocks = [];
  const notes = [];
  let shown = 0;
  for (const sheet of elements(body, "table:table")) {
    if (styles.get(sheet.attrs["table:style-name"])?.table["table:display"] === "false") continue;
    const rows = [];
    const readRows = (parent) => {
      for (const child of elements(parent)) {
        if (child.name === "table:table-row-group" || child.name === "table:table-header-rows" || child.name === "table:table-rows") readRows(child);
        else if (child.name === "table:table-row") {
          const cells = [];
          for (const cell of elements(child)) {
            if (cell.name !== "table:table-cell" && cell.name !== "table:covered-table-cell") continue;
            const text = cell.name === "table:table-cell" ? cellText(cell) : "";
            const repeat = Math.min(Number(cell.attrs["table:number-columns-repeated"] ?? 1), text ? 50 : 200);
            for (let i = 0; i < repeat; i++) cells.push(text);
          }
          const empty = cells.every((c) => c === "");
          const repeat = Math.min(Number(child.attrs["table:number-rows-repeated"] ?? 1), empty ? 3 : 200);
          for (let i = 0; i < repeat && rows.length < MAX_ROWS; i++) rows.push(cells.slice(0, 700));
        }
      }
    };
    readRows(sheet);
    const made = sheetBlocks(sheet.attrs["table:name"] ?? `Sheet ${shown + 1}`, rows, { heading: true });
    if (blocks.length) blocks.push({ type: "pagebreak" });
    blocks.push(...made.blocks);
    notes.push(...made.notes);
    shown++;
  }
  if (!shown) notes.push("This workbook has no visible sheets.");
  return { blocks, page: sheetPage, title, notes, defaultSize: 9 };
}
