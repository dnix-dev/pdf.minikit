import { element, elements, parseXml, textOf } from "./xml.js";
import { readPackage, resolvePath } from "./zip.js";
import { sheetBlocks, sheetPage } from "./sheet.js";

/** Excel workbooks: each visible sheet as a table, with numbers and dates written as Excel shows them. */

const BUILT_IN = {
  0: "General", 1: "0", 2: "0.00", 3: "#,##0", 4: "#,##0.00", 9: "0%", 10: "0.00%", 11: "0.00E+00",
  14: "yyyy-mm-dd", 15: "d-mmm-yy", 16: "d-mmm", 17: "mmm-yy", 18: "h:mm AM/PM", 19: "h:mm:ss AM/PM", 20: "h:mm",
  21: "h:mm:ss", 22: "yyyy-mm-dd h:mm", 37: "#,##0;(#,##0)", 38: "#,##0;(#,##0)", 39: "#,##0.00;(#,##0.00)",
  40: "#,##0.00;(#,##0.00)", 45: "mm:ss", 46: "[h]:mm:ss", 47: "mm:ss.0", 49: "@",
};
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The part of a format that applies to this value (positive; negative; zero). */
function section(format, value) {
  const parts = format.split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  if (parts.length > 1 && value < 0) return { text: parts[1], negative: true };
  if (parts.length > 2 && value === 0) return { text: parts[2] };
  return { text: parts[0] };
}
const stripped = (format) => format.replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "").replace(/\\./g, "").replace(/_./g, "").replace(/\*./g, "");
const isDateFormat = (format) => /[ymdhs]/i.test(stripped(format)) && !/^general$/i.test(format) && !/[#0]/.test(stripped(format).replace(/[ms]+/gi, ""));

function dateParts(serial, date1904) {
  // Excel counts days from 1899-12-30 (and wrongly has a 29 February 1900).
  const base = Date.UTC(date1904 ? 1904 : 1899, date1904 ? 0 : 11, date1904 ? 1 : 30);
  const ms = Math.round(serial * 86400000);
  return new Date(base + ms);
}

function formatDate(serial, format, date1904) {
  const date = dateParts(serial, date1904);
  const clean = section(format, serial).text.replace(/\[(?!h|m|s)[^\]]*\]/gi, "");
  const twelve = /AM\/PM|A\/P/i.test(clean);
  const hours = date.getUTCHours();
  let out = "";
  const pattern = /"([^"]*)"|\\(.)|_.|\*.|(\[h+\]|\[m+\]|\[s+\])|(yyyy|yy|mmmmm|mmmm|mmm|mm|m|dddd|ddd|dd|d|hh|h|ss|s|AM\/PM|A\/P|\.0+)|(.)/gi;
  const tokens = [...clean.matchAll(pattern)];
  tokens.forEach((match, index) => {
    const [, quoted, escaped, elapsed, token, other] = match;
    if (quoted !== undefined) out += quoted;
    else if (escaped !== undefined) out += escaped;
    else if (elapsed) {
      const unit = elapsed[1].toLowerCase();
      const total = serial * 24;
      out += String(Math.floor(unit === "h" ? total : unit === "m" ? total * 60 : total * 3600));
    } else if (token) {
      const t = token.toLowerCase();
      // "m" after an hour or before a second is minutes, not months.
      const before = tokens.slice(0, index).reverse().find((m) => m[4] && /^(h|hh|s|ss|d|dd|yy|yyyy|mmm|mm|m)$/i.test(m[4]));
      const after = tokens.slice(index + 1).find((m) => m[4] && /^(h|hh|s|ss|d|dd|yy|yyyy|mmm|mm|m)$/i.test(m[4]));
      const minutes = (t === "m" || t === "mm") && ((before && /^hh?$/i.test(before[4])) || (after && /^ss?$/i.test(after[4])));
      if (t === "yyyy") out += String(date.getUTCFullYear());
      else if (t === "yy") out += String(date.getUTCFullYear()).slice(-2);
      else if (minutes) out += t === "mm" ? String(date.getUTCMinutes()).padStart(2, "0") : String(date.getUTCMinutes());
      else if (t === "mmmmm") out += MONTHS[date.getUTCMonth()][0];
      else if (t === "mmmm") out += MONTHS[date.getUTCMonth()];
      else if (t === "mmm") out += MONTHS[date.getUTCMonth()].slice(0, 3);
      else if (t === "mm") out += String(date.getUTCMonth() + 1).padStart(2, "0");
      else if (t === "m") out += String(date.getUTCMonth() + 1);
      else if (t === "dddd") out += DAYS[date.getUTCDay()];
      else if (t === "ddd") out += DAYS[date.getUTCDay()].slice(0, 3);
      else if (t === "dd") out += String(date.getUTCDate()).padStart(2, "0");
      else if (t === "d") out += String(date.getUTCDate());
      else if (t === "hh" || t === "h") {
        const h = twelve ? hours % 12 || 12 : hours;
        out += t === "hh" ? String(h).padStart(2, "0") : String(h);
      } else if (t === "ss") out += String(date.getUTCSeconds()).padStart(2, "0");
      else if (t === "s") out += String(date.getUTCSeconds());
      else if (t === "am/pm") out += hours < 12 ? "AM" : "PM";
      else if (t === "a/p") out += hours < 12 ? "A" : "P";
      else if (t.startsWith(".")) out += String(Math.floor((serial * 86400) % 1 * 10 ** (t.length - 1))).padStart(t.length - 1, "0");
    } else out += other ?? "";
  });
  return out;
}

function group(digits) {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function formatNumber(value, format) {
  if (!format || /^general$/i.test(format)) {
    if (Number.isInteger(value)) return String(value);
    const text = Number(value.toPrecision(10)).toString();
    return /e/i.test(text) ? Number(value.toPrecision(6)).toString() : text;
  }
  const { text, negative } = section(format, value);
  const body = text.replace(/\[[^\]]*\]/g, "");
  if (/^@$/.test(body.trim())) return String(value);
  const percent = /%/.test(stripped(body));
  let n = Math.abs(value) * (percent ? 100 : 1);
  if (/E[+-]/i.test(body)) {
    const decimals = (/\.(0+)/.exec(body)?.[1] ?? "").length;
    return value.toExponential(decimals).replace("e", "E").replace(/E([+-])(\d)$/, "E$10$2");
  }
  const numeric = /[#0?][#0,?]*(?:\.[0#?]+)?/.exec(stripped(body));
  const decimals = ((numeric && /\.([0#?]+)/.exec(numeric[0])?.[1]) ?? "").length;
  const minDecimals = ((numeric && /\.(0+)/.exec(numeric[0])?.[1]) ?? "").length;
  const thousands = numeric ? /,/.test(numeric[0].split(".")[0]) : false;
  // The comma trailing the digits scales by a thousand each.
  const scale = numeric ? (/[#0](,+)(?:\.|$)/.exec(numeric[0])?.[1].length ?? 0) : 0;
  n = n / 1000 ** scale;
  let fixed = n.toFixed(decimals);
  if (decimals > minDecimals && fixed.includes(".")) {
    fixed = fixed.replace(new RegExp(`0{0,${decimals - minDecimals}}$`), "").replace(/\.$/, "");
  }
  let [whole, fraction] = fixed.split(".");
  if (thousands) whole = group(whole);
  const minDigits = (/^[^.]*$/.exec(numeric?.[0].split(".")[0] ?? "")?.[0].replace(/[^0]/g, "").length) ?? 0;
  whole = whole.padStart(minDigits, "0");
  if (whole === "0" && numeric && !/0/.test(numeric[0].split(".")[0]) && fraction) whole = "";
  const number = fraction !== undefined ? `${whole}.${fraction}` : whole;
  // Everything round the digits in the format: currency signs, brackets, percent signs, quoted words.
  const rebuilt = body.replace(/"([^"]*)"|\\(.)|_.|\*.|[#0?][#0,?]*(?:\.[0#?]+)?|(.)/g, (m, quoted, escaped, other) => {
    if (quoted !== undefined) return quoted;
    if (escaped !== undefined) return escaped;
    if (other !== undefined) return other;
    if (m.startsWith("_") || m.startsWith("*")) return "";
    return `\u0000${number}\u0000`;
  });
  const merged = rebuilt.replace(/\u0000([^\u0000]*)\u0000(\u0000([^\u0000]*)\u0000)*/g, "$1");
  const sign = value < 0 && !negative ? "-" : "";
  return sign + merged;
}

export async function xlsxToDoc(bytes, { title } = {}) {
  const pkg = readPackage(bytes, (name) => /^xl\/(workbook|sharedStrings|styles)\.xml$|^xl\/_rels\/workbook\.xml\.rels$|^xl\/worksheets\/[^/]+\.xml$/.test(name));
  const workbookXml = pkg.text("xl/workbook.xml");
  if (!workbookXml) throw new Error("This is not an Excel workbook.");
  const workbook = parseXml(workbookXml);
  const date1904 = element(workbook, "workbookPr")?.attrs.date1904 === "1";

  const rels = new Map();
  for (const rel of elements(parseXml(pkg.text("xl/_rels/workbook.xml.rels") ?? "<r/>"), "Relationship")) rels.set(rel.attrs.Id, rel.attrs.Target);

  const strings = [];
  const sharedXml = pkg.text("xl/sharedStrings.xml");
  if (sharedXml) {
    for (const si of elements(parseXml(sharedXml), "si")) {
      // Phonetic runs (rPh) are not part of the text.
      const parts = si.children.filter((c) => typeof c !== "string" && c.name !== "rPh");
      strings.push(parts.map((c) => textOf(c)).join(""));
    }
  }

  // Which number format each cell style uses.
  const formats = new Map();
  const cellFormats = [];
  const stylesXml = pkg.text("xl/styles.xml");
  if (stylesXml) {
    const styles = parseXml(stylesXml);
    for (const fmt of elements(element(styles, "numFmts"), "numFmt")) formats.set(Number(fmt.attrs.numFmtId), fmt.attrs.formatCode);
    for (const xf of elements(element(styles, "cellXfs"), "xf")) cellFormats.push(Number(xf.attrs.numFmtId ?? 0));
  }
  const formatOf = (style) => {
    const id = cellFormats[style ?? 0] ?? 0;
    return formats.get(id) ?? BUILT_IN[id] ?? "General";
  };

  const blocks = [];
  const notes = [];
  const sheets = elements(element(workbook, "sheets"), "sheet");
  let shown = 0;
  for (const sheet of sheets) {
    if (sheet.attrs.state === "hidden" || sheet.attrs.state === "veryHidden") continue;
    const target = rels.get(sheet.attrs["r:id"]);
    const path = target && resolvePath("xl/workbook.xml", target);
    const xml = path && pkg.text(path);
    if (!xml) continue;
    const rows = [];
    for (const rowNode of elements(element(parseXml(xml), "sheetData"), "row")) {
      const rowIndex = Number(rowNode.attrs.r ?? rows.length + 1) - 1;
      if (rowIndex > 40000) break;
      const cells = [];
      for (const c of elements(rowNode, "c")) {
        const ref = /^([A-Z]+)/.exec(c.attrs.r ?? "");
        let column = cells.length;
        if (ref) {
          column = 0;
          for (const letter of ref[1]) column = column * 26 + letter.charCodeAt(0) - 64;
          column -= 1;
        }
        if (column > 700) continue;
        const type = c.attrs.t;
        const valueText = textOf(element(c, "v"));
        let value = "";
        if (type === "s") value = strings[Number(valueText)] ?? "";
        else if (type === "inlineStr") value = textOf(element(c, "is"));
        else if (type === "str" || type === "e") value = valueText;
        else if (type === "b") value = valueText === "1" ? "TRUE" : "FALSE";
        else if (valueText !== "") {
          const n = Number(valueText);
          const format = formatOf(Number(c.attrs.s ?? 0));
          value = Number.isFinite(n) ? (isDateFormat(format) ? formatDate(n, format, date1904) : formatNumber(n, format)) : valueText;
        }
        cells[column] = value;
      }
      rows[rowIndex] = Array.from(cells, (v) => v ?? "");
    }
    const dense = Array.from(rows, (row) => row ?? []);
    const made = sheetBlocks(sheet.attrs.name ?? `Sheet ${shown + 1}`, dense, { heading: true });
    if (blocks.length) blocks.push({ type: "pagebreak" });
    blocks.push(...made.blocks);
    notes.push(...made.notes);
    shown++;
  }
  if (!shown) notes.push("This workbook has no visible sheets.");
  return { blocks, page: sheetPage, title, notes, defaultSize: 9 };
}

export { formatNumber, formatDate, isDateFormat };
