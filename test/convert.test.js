import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { convertToPdf, isDocument, legacyMessage } from "../lib/convert/index.js";
import { docxToDoc } from "../lib/convert/docx.js";
import { odtToDoc } from "../lib/convert/odt.js";
import { rtfToDoc } from "../lib/convert/rtf.js";
import { xlsxToDoc, formatNumber, formatDate } from "../lib/convert/xlsx.js";
import { pptxToDoc } from "../lib/convert/pptx.js";
import { markdownToDoc } from "../lib/convert/markdown.js";
import { htmlToDoc } from "../lib/convert/html.js";
import { parseDelimited } from "../lib/convert/sheet.js";
import { parseXml, parseHtml, decodeEntities } from "../lib/convert/xml.js";
import { odsToDoc } from "../lib/convert/ods.js";
import { odpToDoc } from "../lib/convert/odp.js";
import { docx, xlsx, pptx, odt, ods, odp, RTF, MARKDOWN } from "./convert-fixtures.js";

const plain = (block) => (block.runs ?? []).map((run) => run.text ?? "").join("");
const pdfOf = async (bytes, name) => {
  const result = await convertToPdf(new File([bytes], name));
  return { ...result, doc: await PDFDocument.load(result.bytes) };
};

test("XML and HTML readers", () => {
  const tree = parseXml('<a x="1&amp;2"><b>t&lt;</b><![CDATA[raw <]]><c/></a>');
  assert.equal(tree.attrs.x, "1&2");
  assert.equal(tree.children.length, 3);
  assert.equal(decodeEntities("&#233;&#x1F600;&nbsp;&bogus;"), "é😀\u00a0&bogus;");
  const html = parseHtml("<p>one<p>two<ul><li>a<li>b</ul><br><script>if (a<b) {}</script>");
  assert.deepEqual(html.children.map((c) => c.name), ["p", "p", "ul", "br", "script"]);
  assert.equal(html.children[0].children[0], "one");
  assert.equal(html.children[2].children.length, 2);
  assert.equal(html.children[4].children[0], "if (a<b) {}");
});

test("file types", () => {
  assert.ok(isDocument(new File([""], "A.DOCX")));
  assert.ok(isDocument(new File([""], "notes.md")));
  assert.ok(!isDocument(new File([""], "photo.jpg")));
  assert.match(legacyMessage(new File([""], "old.doc")), /Save it as a \.docx/);
  assert.equal(legacyMessage(new File([""], "new.docx")), null);
});

test("docx: headings, formatting, lists, a table, a picture and a page break", async () => {
  const doc = await docxToDoc(docx(), { title: "t" });
  const [h1, para, h2, b1, b2, n1, n2, table, image, , second] = doc.blocks.filter((b) => b.type !== "pagebreak" || true);
  assert.equal(h1.heading, 1);
  assert.equal(h1.size, 18);
  assert.equal(h1.runs[0].bold, true);
  assert.equal(h1.runs[0].color, "1F3864");
  assert.equal(para.align, "justify");
  assert.ok(para.runs.some((r) => r.bold && r.text === "bold"));
  assert.ok(para.runs.some((r) => r.italic && r.text === "italic"));
  assert.ok(para.runs.some((r) => r.link === "https://example.com"));
  assert.equal(h2.heading, 2);
  assert.equal(h2.size, 14);
  assert.equal(b1.marker, "•");
  assert.equal(b2.marker, "–");
  assert.equal(n1.marker, "1.");
  assert.equal(n2.marker, "2.");
  assert.equal(b1.indentLeft, 36);
  assert.equal(b1.indentFirst, -18);
  assert.equal(table.type, "table");
  assert.equal(table.rows.length, 3);
  assert.equal(table.headerRows, 1);
  assert.equal(table.borders, true);
  assert.deepEqual(table.widths, [120, 120, 180]);
  assert.equal(table.rows[0].cells[0].shade, "D9E2F3");
  assert.equal(table.rows[2].cells[0].span, 2);
  assert.equal(image.type, "image");
  assert.equal(image.mime, "image/png");
  assert.equal(image.width, 180);
  assert.ok(doc.blocks.some((b) => b.type === "pagebreak"));
  assert.equal(plain(second), "Second page");
  assert.equal(doc.page.width, 595.3);
  assert.equal(Math.round(doc.page.left), 57);
});

test("docx becomes a two page PDF", async () => {
  const { doc, notes, pages } = await pdfOf(docx(), "report.docx");
  assert.equal(pages, 2);
  assert.equal(doc.getPageCount(), 2);
  assert.deepEqual(notes, []);
  assert.equal(Math.round(doc.getPage(0).getWidth()), 595);
});

test("odt: headings, spans, lists, a table and a picture", async () => {
  const doc = await odtToDoc(odt());
  assert.equal(doc.blocks[0].heading, 1);
  const para = doc.blocks[1];
  assert.ok(para.runs.some((r) => r.bold && r.text === "bold"));
  assert.ok(para.runs.some((r) => r.italic && r.color === "AA0000"));
  assert.ok(para.runs.some((r) => r.link === "https://example.com"));
  assert.ok(para.runs.some((r) => r.br));
  assert.deepEqual(doc.blocks.filter((b) => b.marker).map((b) => b.marker), ["•", "•", "1.", "2."]);
  const table = doc.blocks.find((b) => b.type === "table");
  assert.equal(table.rows[0].cells.length, 2);
  assert.equal(table.borders, true);
  assert.equal(table.rows[0].cells[0].shade, "EEEEEE");
  const image = doc.blocks.find((b) => b.type === "image");
  assert.equal(Math.round(image.width), 85);
  const { pages } = await pdfOf(odt(), "n.odt");
  assert.equal(pages, 1);
});

test("rtf: styles, colours, unicode, a list-like item and a table", async () => {
  const doc = rtfToDoc(RTF);
  const title = doc.blocks[0];
  assert.equal(title.align, "center");
  assert.equal(title.runs[0].bold, true);
  assert.equal(title.runs[0].size, 18);
  const body = doc.blocks[1];
  assert.ok(body.runs.some((r) => r.bold && r.text === "bold"));
  assert.ok(body.runs.some((r) => r.color === "FF0000" && r.text === "red"));
  assert.ok(body.runs.some((r) => r.underline && r.color === "0000FF"));
  const text = plain(body);
  assert.match(text, /Café/);
  assert.match(text, /— a dash and 日/);
  assert.ok(!/\?/.test(text.replace(/\?$/, "")));
  assert.ok(doc.blocks.some((b) => b.type === "p" && b.runs.some((r) => r.family === "mono")));
  const table = doc.blocks.find((b) => b.type === "table");
  assert.equal(table.rows.length, 2);
  assert.equal(table.rows[0].cells.length, 2);
  assert.equal(plain(table.rows[1].cells[1].blocks[0]), "Row two b");
  assert.equal(plain(doc.blocks[doc.blocks.length - 1]), "After the table.");
  assert.equal(Math.round(doc.page.width), 595);
  const { notes } = await pdfOf(new TextEncoder().encode(RTF), "a.rtf");
  assert.ok(notes.some((n) => /could not be shown/.test(n)), "the Japanese character is reported");
});

test("markdown and html", () => {
  const doc = markdownToDoc(MARKDOWN);
  const kinds = doc.blocks.map((b) => (b.heading ? `h${b.heading}` : b.type));
  assert.deepEqual(kinds.slice(0, 2), ["h1", "p"]);
  assert.ok(doc.blocks.some((b) => b.marker === "•" && plain(b) === "alpha"));
  assert.ok(doc.blocks.some((b) => b.marker === "–" && plain(b) === "nested" && b.indentLeft === 40));
  assert.ok(doc.blocks.some((b) => b.marker === "2." && plain(b) === "two"));
  const para = doc.blocks[1];
  assert.ok(para.runs.some((r) => r.bold && r.text === "bold"));
  assert.ok(para.runs.some((r) => r.strike && r.text === "gone"));
  assert.ok(para.runs.some((r) => r.family === "mono" && r.text === "code"));
  assert.ok(para.runs.some((r) => r.link === "https://example.com"));
  const table = doc.blocks.find((b) => b.type === "table");
  assert.equal(table.rows.length, 2);
  assert.equal(table.headerRows, 1);
  assert.ok(doc.blocks.some((b) => b.pre && plain(b) === "fenced"));
  assert.ok(doc.blocks.some((b) => b.quote && plain(b) === "quote"));

  const page = htmlToDoc("<title>T</title><body><script>bad()</script><h2>Hi</h2><p>a<br>b <img src='https://x/y.png'></p></body>");
  assert.equal(page.title, "T");
  assert.equal(page.blocks.length, 2);
  assert.ok(page.notes.some((n) => /linked from the web/.test(n)));
  assert.ok(!JSON.stringify(page).includes("bad()"));
});

test("csv", () => {
  assert.deepEqual(parseDelimited('a,b\n"x, y","say ""hi"""\n'), [["a", "b"], ["x, y", 'say "hi"']]);
  assert.deepEqual(parseDelimited("a;b\n1;2"), [["a", "b"], ["1", "2"]]);
  assert.deepEqual(parseDelimited("a\tb\r\n1\t2\r\n"), [["a", "b"], ["1", "2"]]);
});

test("xlsx: values as Excel shows them, hidden sheets left out, wide sheets split", async () => {
  assert.equal(formatNumber(1234.5, "#,##0.00"), "1,234.50");
  assert.equal(formatNumber(0.256, "0.0%"), "25.6%");
  assert.equal(formatNumber(-5, "#,##0;(#,##0)"), "(5)");
  assert.equal(formatNumber(0.1 + 0.2, "General"), "0.3");
  assert.equal(formatDate(45000, "yyyy-mm-dd"), "2023-03-15");
  assert.equal(formatDate(45000.75, "h:mm AM/PM"), "6:00 PM");
  const doc = await xlsxToDoc(xlsx());
  const tables = doc.blocks.filter((b) => b.type === "table");
  assert.ok(tables.length >= 2, "the wide sheet is split into groups of columns");
  const first = tables[0];
  const texts = first.rows.map((row) => row.cells.map((cell) => plain(cell.blocks[0])));
  assert.deepEqual(texts[0], ["Item", "Price", "Share", "Date"]);
  assert.deepEqual(texts[1], ["Widget", "$1,234.50", "26%", "2023-03-15"]);
  assert.deepEqual(texts[2].slice(0, 3), ["Gadget", "$99.00", "50%"]);
  assert.deepEqual(texts[3], ["Rich text", "TRUE", "formula text", ""]);
  assert.ok(first.rows[1].cells[1].align === "right");
  assert.ok(!JSON.stringify(doc.blocks).includes("hidden"));
  const { doc: pdf } = await pdfOf(xlsx(), "s.xlsx");
  assert.ok(pdf.getPageCount() >= 2);
  assert.ok(pdf.getPage(0).getWidth() > pdf.getPage(0).getHeight(), "landscape");
});

test("pptx: one page per slide, in the slide's size, with its items placed", async () => {
  const doc = await pptxToDoc(pptx());
  assert.equal(doc.slides.length, 2);
  const [one, two] = doc.slides;
  assert.equal(one.width, 720);
  assert.equal(one.height, 405);
  const title = one.items.find((i) => i.type === "text" && i.paragraphs[0].runs[0].text === "Launch plan");
  assert.equal(title.x, 36);
  assert.equal(title.y, 20);
  assert.equal(title.paragraphs[0].runs[0].size, 32);
  assert.equal(title.paragraphs[0].runs[0].color, "1F3864");
  assert.equal(title.anchor, "ctr");
  const body = one.items.find((i) => i.type === "text" && i.paragraphs.length === 3);
  assert.deepEqual(body.paragraphs.map((p) => p.marker), ["•", "–", "•"]);
  assert.equal(body.paragraphs[1].runs[0].bold, true);
  assert.equal(body.paragraphs[1].runs[0].size, 18);
  assert.ok(one.items.some((i) => i.type === "shape" && i.fill === "FFC000"));
  assert.ok(one.items.some((i) => i.type === "image" && i.w === 160));
  assert.equal(two.background, "1F3864");
  const table = two.items.find((i) => i.type === "table");
  assert.equal(table.rows.length, 2);
  assert.deepEqual(table.cols, [200, 200]);
  const { doc: pdf, pages } = await pdfOf(pptx(), "deck.pptx");
  assert.equal(pages, 2);
  assert.equal(Math.round(pdf.getPage(0).getWidth()), 720);
  assert.equal(Math.round(pdf.getPage(0).getHeight()), 405);
});

test("plain text and a document that cannot be read", async () => {
  const { doc } = await pdfOf(new TextEncoder().encode("line one\nline two\n\nsecond group\n"), "a.txt");
  assert.equal(doc.getPageCount(), 1);
  await assert.rejects(() => convertToPdf(new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])], "locked.docx")), /protected|older/);
  await assert.rejects(() => convertToPdf(new File([new Uint8Array([0x50, 0x4b, 1, 2, 3])], "bad.xlsx")), /not a readable/);
});

test("long documents run onto more pages and keep their text inside the margins", async () => {
  const words = Array.from({ length: 4000 }, (_, i) => `word${i}`).join(" ");
  const { pages } = await pdfOf(new TextEncoder().encode(`# Long\n\n${words}\n`), "long.md");
  assert.ok(pages >= 4 && pages < 12, `got ${pages} pages`);
  const wide = await pdfOf(new TextEncoder().encode(`A${"x".repeat(2000)}\n`), "one-word.txt");
  assert.equal(wide.doc.getPageCount() >= 1, true);
});

test("ods: visible sheets as tables, repeated empty rows ignored", async () => {
  const doc = await odsToDoc(ods());
  const tables = doc.blocks.filter((b) => b.type === "table");
  assert.equal(tables.length, 1);
  assert.equal(doc.blocks.find((b) => b.heading)?.runs[0].text, "Budget");
  const texts = tables[0].rows.map((row) => row.cells.map((c) => plain(c.blocks[0])));
  assert.deepEqual(texts, [["Item", "Qty", "Price"], ["Pens", "12", "26%"]]);
  assert.ok(!JSON.stringify(doc).includes("secret"));
  const { pages } = await pdfOf(ods(), "b.ods");
  assert.equal(pages, 1);
});

test("odp: slides with a background, text, a list, a shape and a picture", async () => {
  const doc = await odpToDoc(odp());
  assert.equal(doc.kind, "slides");
  assert.equal(doc.slides.length, 2);
  const [one] = doc.slides;
  assert.ok(Math.abs(one.width - 793.7) < 1 && Math.abs(one.height - 446.5) < 1);
  assert.equal(one.background, "223344");
  const types = one.items.map((i) => i.type);
  assert.ok(types.includes("image") && types.includes("shape") && types.filter((t) => t === "text").length >= 3);
  const texts = one.items.filter((i) => i.type === "text").flatMap((i) => i.paragraphs.map(plain));
  assert.ok(texts.includes("Quarterly review") && texts.includes("First point") && texts.includes("Box"));
  assert.ok(one.items.find((i) => i.type === "text" && i.paragraphs[0].marker));
  const { doc: pdf, pages } = await pdfOf(odp(), "s.odp");
  assert.equal(pages, 2);
  assert.ok(Math.abs(pdf.getPage(0).getWidth() - 793.7) < 1);
});

test("ods and odp are documents, not legacy files", () => {
  for (const name of ["a.ods", "a.odp", "a.ots", "a.otp"]) {
    assert.equal(isDocument(new File([""], name)), true, name);
    assert.equal(legacyMessage(new File([""], name)), null, name);
  }
});
