import { strToU8, zipSync } from "fflate";
import { deflateSync } from "node:zlib";

/** Small documents made by hand, so that the readers can be tested without any office program. */

const crc = (() => {
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  return (bytes) => {
    let c = 0xffffffff;
    for (const b of bytes) c = table[(c ^ b) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
})();

/** A solid-colour PNG. */
export function png(width, height, [r, g, b]) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), Buffer.from(data)]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: width }, () => [r, g, b]).flat())]);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}

const NS_W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

export function docx() {
  const run = (text, props = "") => `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}<w:t xml:space="preserve">${text}</w:t></w:r>`;
  const cell = (text, extra = "", props = "") => `<w:tc><w:tcPr>${extra}</w:tcPr><w:p>${run(text, props)}</w:p></w:tc>`;
  const body = `
<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr>${run("Project report")}</w:p>
<w:p><w:pPr><w:jc w:val="both"/></w:pPr>${run("A paragraph with ")}${run("bold", "<w:b/>")}${run(", ")}${run("italic", "<w:i/>")}${run(" and ")}${run("red", '<w:color w:val="C00000"/>')}${run(" text, plus a ")}<w:hyperlink r:id="rIdLink">${run("link", '<w:color w:val="0563C1"/><w:u w:val="single"/>')}</w:hyperlink>${run(". It goes on long enough that the line wraps and the text is justified across the full width of the page for checking.")}</w:p>
<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr>${run("Tasks")}</w:p>
<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>${run("First bullet")}</w:p>
<w:p><w:pPr><w:numPr><w:ilvl w:val="1"/><w:numId w:val="1"/></w:numPr></w:pPr>${run("Nested bullet")}</w:p>
<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr></w:pPr>${run("Step one")}</w:p>
<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr></w:pPr>${run("Step two")}</w:p>
<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/></w:tblPr><w:tblGrid><w:gridCol w:w="2400"/><w:gridCol w:w="2400"/><w:gridCol w:w="3600"/></w:tblGrid>
<w:tr><w:trPr><w:tblHeader/></w:trPr>${cell("Region", '<w:shd w:val="clear" w:fill="D9E2F3"/>', "<w:b/>")}${cell("Total", '<w:shd w:val="clear" w:fill="D9E2F3"/>', "<w:b/>")}${cell("Comment", '<w:shd w:val="clear" w:fill="D9E2F3"/>', "<w:b/>")}</w:tr>
<w:tr>${cell("North")}${cell("1,250")}${cell("Ahead of plan")}</w:tr>
<w:tr>${cell("Everything else", '<w:gridSpan w:val="2"/>')}${cell("See notes")}</w:tr></w:tbl>
<w:p><w:r><w:drawing><wp:inline><wp:extent cx="2286000" cy="1143000"/><a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip r:embed="rIdImg"/></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>
<w:p><w:r><w:br w:type="page"/></w:r>${run("Second page")}</w:p>
<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr>`;
  const files = {
    "[Content_Types].xml": strToU8(`${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>`),
    "word/document.xml": strToU8(`${XML}<w:document ${NS_W}><w:body>${body}</w:body></w:document>`),
    "word/_rels/document.xml.rels": strToU8(`${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdLink" Type="hyperlink" Target="https://example.com" TargetMode="External"/><Relationship Id="rIdImg" Type="image" Target="media/image1.png"/></Relationships>`),
    "word/media/image1.png": png(200, 100, [220, 120, 40]),
    "word/styles.xml": strToU8(`${XML}<w:styles ${NS_W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/></w:pPr><w:rPr><w:b/><w:color w:val="1F3864"/><w:sz w:val="36"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Heading1"/><w:rPr><w:sz w:val="28"/></w:rPr></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/></w:style></w:styles>`),
    "word/numbering.xml": strToU8(`${XML}<w:numbering ${NS_W}>
<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl><w:lvl w:ilvl="1"><w:numFmt w:val="bullet"/><w:lvlText w:val="o"/><w:pPr><w:ind w:left="1440" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>
<w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>`),
  };
  return zipSync(files);
}

export function xlsx() {
  const sheet = (rows) => `${XML}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`;
  const files = {
    "xl/workbook.xml": strToU8(`${XML}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sales" sheetId="1" r:id="rId1"/><sheet name="Secret" sheetId="2" state="hidden" r:id="rId2"/><sheet name="Wide" sheetId="3" r:id="rId3"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Target="worksheets/sheet3.xml"/></Relationships>`),
    "xl/sharedStrings.xml": strToU8(`${XML}<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Item</t></si><si><t>Price</t></si><si><t>Share</t></si><si><t>Date</t></si><si><t>Widget</t></si><si><t>Gadget</t></si><si><r><t>Rich </t></r><r><t>text</t></r></si></sst>`),
    "xl/styles.xml": strToU8(`${XML}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/></numFmts><cellXfs count="4"><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="9"/><xf numFmtId="14"/></cellXfs></styleSheet>`),
    "xl/worksheets/sheet1.xml": strToU8(sheet(`<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c></row>
<row r="2"><c r="A2" t="s"><v>4</v></c><c r="B2" s="1"><v>1234.5</v></c><c r="C2" s="2"><v>0.256</v></c><c r="D2" s="3"><v>45000</v></c></row>
<row r="3"><c r="A3" t="s"><v>5</v></c><c r="B3" s="1"><v>99</v></c><c r="C3" s="2"><v>0.5</v></c><c r="D3" s="3"><v>45366</v></c></row>
<row r="4"><c r="A4" t="s"><v>6</v></c><c r="B4" t="b"><v>1</v></c><c r="C4" t="str"><v>formula text</v></c></row>`)),
    "xl/worksheets/sheet2.xml": strToU8(sheet(`<row r="1"><c r="A1" t="inlineStr"><is><t>hidden</t></is></c></row>`)),
    "xl/worksheets/sheet3.xml": strToU8(sheet(`<row r="1">${Array.from({ length: 40 }, (_, i) => `<c r="${colName(i)}1" t="inlineStr"><is><t>Column number ${i + 1}</t></is></c>`).join("")}</row><row r="2">${Array.from({ length: 40 }, (_, i) => `<c r="${colName(i)}2"><v>${i * 1000}</v></c>`).join("")}</row>`)),
  };
  return zipSync(files);
}
const colName = (i) => (i >= 26 ? colName(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

export function pptx() {
  const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const xfrm = (x, y, w, h) => `<a:xfrm><a:off x="${x * 12700}" y="${y * 12700}"/><a:ext cx="${w * 12700}" cy="${h * 12700}"/></a:xfrm>`;
  const files = {
    "ppt/presentation.xml": strToU8(`${XML}<p:presentation ${NS}><p:sldIdLst><p:sldId id="256" r:id="rId1"/><p:sldId id="257" r:id="rId2"/></p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/></p:presentation>`),
    "ppt/_rels/presentation.xml.rels": strToU8(`${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="slides/slide1.xml"/><Relationship Id="rId2" Target="slides/slide2.xml"/></Relationships>`),
    "ppt/theme/theme1.xml": strToU8(`${XML}<a:theme ${NS}><a:themeElements><a:clrScheme name="x"><a:dk1><a:sysClr lastClr="000000"/></a:dk1><a:lt1><a:sysClr lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F3864"/></a:dk2><a:lt2><a:srgbClr val="E7E6E6"/></a:lt2><a:accent1><a:srgbClr val="4472C4"/></a:accent1></a:clrScheme><a:fontScheme name="f"><a:majorFont><a:latin typeface="Calibri Light"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme></a:themeElements></a:theme>`),
    "ppt/slideMasters/slideMaster1.xml": strToU8(`${XML}<p:sldMaster ${NS}><p:cSld><p:spTree>
<p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr>${xfrm(36, 20, 648, 70)}</p:spPr><p:txBody><a:bodyPr anchor="ctr"/></p:txBody></p:sp>
<p:sp><p:nvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr>${xfrm(36, 100, 648, 260)}</p:spPr><p:txBody><a:bodyPr/></p:txBody></p:sp></p:spTree></p:cSld>
<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2"/>
<p:txStyles><p:titleStyle><a:lvl1pPr algn="l"><a:defRPr sz="3200" b="1"><a:solidFill><a:schemeClr val="tx2"/></a:solidFill></a:defRPr></a:lvl1pPr></p:titleStyle>
<p:bodyStyle><a:lvl1pPr marL="285750" indent="-285750"><a:buChar char="•"/><a:defRPr sz="2000"/></a:lvl1pPr><a:lvl2pPr marL="571500" indent="-285750"><a:buChar char="–"/><a:defRPr sz="1800"/></a:lvl2pPr></p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>`),
    "ppt/slideLayouts/slideLayout1.xml": strToU8(`${XML}<p:sldLayout ${NS}><p:cSld><p:spTree/></p:cSld></p:sldLayout>`),
    "ppt/slideLayouts/_rels/slideLayout1.xml.rels": strToU8(`${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`),
    "ppt/slides/_rels/slide1.xml.rels": strToU8(`${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="image" Target="../media/image1.png"/></Relationships>`),
    "ppt/slides/_rels/slide2.xml.rels": strToU8(`${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`),
    "ppt/media/image1.png": png(160, 90, [70, 130, 200]),
    "ppt/slides/slide1.xml": strToU8(`${XML}<p:sld ${NS}><p:cSld><p:spTree>
<p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:p><a:r><a:t>Launch plan</a:t></a:r></a:p></p:txBody></p:sp>
<p:sp><p:nvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr><a:normAutofit/></a:bodyPr><a:p><a:r><a:t>Build the thing</a:t></a:r></a:p><a:p><a:pPr lvl="1"/><a:r><a:rPr b="1"/><a:t>Nested point in bold</a:t></a:r></a:p><a:p><a:r><a:t>Ship it to everyone</a:t></a:r></a:p></p:txBody></p:sp>
<p:sp><p:nvSpPr><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(500, 280, 160, 60)}<a:prstGeom prst="rect"/><a:solidFill><a:srgbClr val="FFC000"/></a:solidFill></p:spPr><p:txBody><a:bodyPr anchor="ctr"/><a:p><a:pPr algn="ctr"/><a:r><a:rPr sz="1600" b="1"/><a:t>Due Friday</a:t></a:r></a:p></p:txBody></p:sp>
<p:pic><p:blipFill><a:blip r:embed="rId2"/></p:blipFill><p:spPr>${xfrm(36, 280, 160, 90)}</p:spPr></p:pic>
</p:spTree></p:cSld></p:sld>`),
    "ppt/slides/slide2.xml": strToU8(`${XML}<p:sld ${NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="1F3864"/></a:solidFill></p:bgPr></p:bg><p:spTree>
<p:sp><p:nvSpPr><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(60, 120, 600, 100)}</p:spPr><p:txBody><a:bodyPr anchor="ctr"/><a:p><a:pPr algn="ctr"/><a:r><a:rPr sz="4000" b="1"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:rPr><a:t>Thank you</a:t></a:r></a:p></p:txBody></p:sp>
<p:graphicFrame><p:nvGraphicFramePr/><p:xfrm><a:off x="${100 * 12700}" y="${250 * 12700}"/><a:ext cx="${400 * 12700}" cy="${60 * 12700}"/></p:xfrm><a:graphic><a:graphicData><a:tbl><a:tblGrid><a:gridCol w="${200 * 12700}"/><a:gridCol w="${200 * 12700}"/></a:tblGrid><a:tr h="${30 * 12700}"><a:tc><a:txBody><a:p><a:r><a:rPr sz="1400" b="1"/><a:t>Owner</a:t></a:r></a:p></a:txBody></a:tc><a:tc><a:txBody><a:p><a:r><a:rPr sz="1400" b="1"/><a:t>Date</a:t></a:r></a:p></a:txBody></a:tc></a:tr><a:tr h="${30 * 12700}"><a:tc><a:txBody><a:p><a:r><a:rPr sz="1400"/><a:t>Sam</a:t></a:r></a:p></a:txBody></a:tc><a:tc><a:txBody><a:p><a:r><a:rPr sz="1400"/><a:t>May 3</a:t></a:r></a:p></a:txBody></a:tc></a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>
</p:spTree></p:cSld></p:sld>`),
  };
  return zipSync(files);
}

export function odt() {
  const NS = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"';
  const files = {
    mimetype: strToU8("application/vnd.oasis.opendocument.text"),
    "Pictures/pic1.png": png(120, 60, [90, 170, 90]),
    "content.xml": strToU8(`${XML}<office:document-content ${NS}><office:automatic-styles>
<style:style style:name="B" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>
<style:style style:name="I" style:family="text"><style:text-properties fo:font-style="italic" fo:color="#aa0000"/></style:style>
<style:style style:name="Cell" style:family="table-cell"><style:table-cell-properties fo:border="0.5pt solid #000000" fo:background-color="#eeeeee"/></style:style>
<text:list-style style:name="L1"><text:list-level-style-bullet text:level="1" text:bullet-char="•"/></text:list-style>
<text:list-style style:name="L2"><text:list-level-style-number text:level="1" style:num-format="1" style:num-suffix="."/></text:list-style></office:automatic-styles>
<office:body><office:text>
<text:h text:outline-level="1">Meeting notes</text:h>
<text:p>Plain, <text:span text:style-name="B">bold</text:span>, <text:span text:style-name="I">italic red</text:span> and a <text:a xlink:href="https://example.com">link</text:a>.<text:line-break/>After a break.</text:p>
<text:list text:style-name="L1"><text:list-item><text:p>Bullet A</text:p></text:list-item><text:list-item><text:p>Bullet B</text:p></text:list-item></text:list>
<text:list text:style-name="L2"><text:list-item><text:p>Number one</text:p></text:list-item><text:list-item><text:p>Number two</text:p></text:list-item></text:list>
<table:table><table:table-column table:number-columns-repeated="2"/><table:table-row><table:table-cell table:style-name="Cell"><text:p>Left</text:p></table:table-cell><table:table-cell table:style-name="Cell"><text:p>Right</text:p></table:table-cell></table:table-row></table:table>
<text:p><draw:frame svg:width="3cm" svg:height="1.5cm"><draw:image xlink:href="Pictures/pic1.png"/></draw:frame></text:p>
</office:text></office:body></office:document-content>`),
  };
  return zipSync(files);
}

const ODF_NS = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:presentation="urn:oasis:names:tc:opendocument:xmlns:presentation:1.0"';

export function ods() {
  const files = {
    mimetype: strToU8("application/vnd.oasis.opendocument.spreadsheet"),
    "content.xml": strToU8(`${XML}<office:document-content ${ODF_NS}><office:automatic-styles>
<style:style style:name="ta1" style:family="table"><style:table-properties table:display="true"/></style:style>
<style:style style:name="ta2" style:family="table"><style:table-properties table:display="false"/></style:style></office:automatic-styles>
<office:body><office:spreadsheet>
<table:table table:name="Budget" table:style-name="ta1"><table:table-column table:number-columns-repeated="3"/>
<table:table-row><table:table-cell office:value-type="string"><text:p>Item</text:p></table:table-cell><table:table-cell office:value-type="string"><text:p>Qty</text:p></table:table-cell><table:table-cell office:value-type="string"><text:p>Price</text:p></table:table-cell></table:table-row>
<table:table-row><table:table-cell office:value-type="string"><text:p>Pens</text:p></table:table-cell><table:table-cell office:value-type="float" office:value="12"><text:p>12</text:p></table:table-cell><table:table-cell office:value-type="percentage" office:value="0.26"><text:p>26%</text:p></table:table-cell></table:table-row>
<table:table-row table:number-rows-repeated="1000"><table:table-cell table:number-columns-repeated="1024"/></table:table-row></table:table>
<table:table table:name="Hidden" table:style-name="ta2"><table:table-row><table:table-cell office:value-type="string"><text:p>secret</text:p></table:table-cell></table:table-row></table:table>
</office:spreadsheet></office:body></office:document-content>`),
  };
  return zipSync(files);
}

export function odp() {
  const files = {
    mimetype: strToU8("application/vnd.oasis.opendocument.presentation"),
    "Pictures/pic1.png": png(100, 60, [200, 60, 60]),
    "styles.xml": strToU8(`${XML}<office:document-styles ${ODF_NS}><office:automatic-styles>
<style:page-layout style:name="PL"><style:page-layout-properties fo:page-width="28cm" fo:page-height="15.75cm"/></style:page-layout></office:automatic-styles>
<office:master-styles><style:master-page style:name="Default" style:page-layout-name="PL" draw:style-name="dp1"/></office:master-styles></office:document-styles>`),
    "content.xml": strToU8(`${XML}<office:document-content ${ODF_NS}><office:automatic-styles>
<style:style style:name="dp1" style:family="drawing-page"><style:drawing-page-properties draw:fill="solid" draw:fill-color="#223344"/></style:style>
<style:style style:name="gr1" style:family="graphic"><style:graphic-properties draw:fill="solid" draw:fill-color="#ffcc00" draw:stroke="solid" svg:stroke-color="#000000"/></style:style>
<style:style style:name="T1" style:family="text"><style:text-properties fo:font-size="28pt" fo:color="#ffffff" fo:font-weight="bold"/></style:style>
<text:list-style style:name="L1"><text:list-level-style-bullet text:level="1" text:bullet-char="•"/></text:list-style></office:automatic-styles>
<office:body><office:presentation>
<draw:page draw:name="One" draw:style-name="dp1" draw:master-page-name="Default">
<draw:frame svg:x="1cm" svg:y="1cm" svg:width="20cm" svg:height="2cm"><draw:text-box><text:p><text:span text:style-name="T1">Quarterly review</text:span></text:p></draw:text-box></draw:frame>
<draw:frame svg:x="1cm" svg:y="4cm" svg:width="14cm" svg:height="5cm"><draw:text-box><text:list text:style-name="L1"><text:list-item><text:p>First point</text:p></text:list-item><text:list-item><text:p>Second point</text:p></text:list-item></text:list></draw:text-box></draw:frame>
<draw:rect draw:style-name="gr1" svg:x="17cm" svg:y="4cm" svg:width="5cm" svg:height="3cm"><text:p>Box</text:p></draw:rect>
<draw:frame svg:x="17cm" svg:y="9cm" svg:width="5cm" svg:height="3cm"><draw:image xlink:href="Pictures/pic1.png"/></draw:frame>
</draw:page>
<draw:page draw:name="Two" draw:master-page-name="Default"><draw:frame svg:x="1cm" svg:y="1cm" svg:width="10cm" svg:height="2cm"><draw:text-box><text:p>Second slide</text:p></draw:text-box></draw:frame></draw:page>
</office:presentation></office:body></office:document-content>`),
  };
  return zipSync(files);
}

export const RTF = String.raw`{\rtf1\ansi\ansicpg1252\deff0{\fonttbl{\f0\froman Times New Roman;}{\f1\fmodern Courier New;}}{\colortbl;\red255\green0\blue0;\red0\green0\blue255;}
\paperw11906\paperh16838\margl1134\margr1134\margt1134\margb1134
\pard\qc\b\fs36 Report title\b0\fs24\par
\pard\ql Plain text with \b bold\b0 , \i italic\i0 , \cf1 red\cf0  and \cf2\ul blue underlined\ulnone\cf0  words. Caf\'e9 and \u8212? a dash and \u26085?.\par
\pard\li720\fi-360\bullet\tab A bullet item\par
\pard\f1 monospaced line\f0\par
\trowd\cellx3000\cellx6000\pard\intbl Cell one\cell Cell two\cell\row
\trowd\cellx3000\cellx6000\pard\intbl Row two a\cell Row two b\cell\row
\pard After the table.\par}`;

export const MARKDOWN = `# Heading one

Some **bold**, *italic*, ~~gone~~, \`code\` and a [link](https://example.com).

## Lists

- alpha
- beta
  - nested
1. one
2. two

| Name | Qty |
|------|----:|
| a | 1 |

\`\`\`
fenced
\`\`\`

> quote
`;
