/**
 * A small XML and HTML reader, so that every document format can be read in the browser and
 * in tests with the same code. Nodes are `{ name, attrs, children }`; text is a plain string
 * among the children. Names keep their prefix (`w:p`, `text:span`).
 */

const NAMED = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", copy: "©", reg: "®", trade: "™", hellip: "…",
  mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", sbquo: "‚", bdquo: "„", bull: "•",
  middot: "·", euro: "€", pound: "£", yen: "¥", cent: "¢", sect: "§", deg: "°", plusmn: "±", times: "×",
  divide: "÷", laquo: "«", raquo: "»", larr: "←", rarr: "→", uarr: "↑", darr: "↓", iexcl: "¡", iquest: "¿",
  para: "¶", frac12: "½", frac14: "¼", frac34: "¾", micro: "µ", ensp: " ", emsp: " ", thinsp: " ",
  dagger: "†", Dagger: "‡", permil: "‰", lsaquo: "‹", rsaquo: "›", shy: "", zwnj: "", zwj: "",
  eacute: "é", egrave: "è", ecirc: "ê", agrave: "à", aacute: "á", acirc: "â", auml: "ä", ouml: "ö", uuml: "ü",
  szlig: "ß", ccedil: "ç", ntilde: "ñ", oacute: "ó", uacute: "ú", iacute: "í", Eacute: "É", Auml: "Ä",
  Ouml: "Ö", Uuml: "Ü",
};

/** Turns `&amp;`, `&#233;` and `&#xE9;` into the characters they stand for. */
export function decodeEntities(text) {
  if (!text.includes("&")) return text;
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (whole, body) => {
    if (body[0] === "#") {
      const code = body[1].toLowerCase() === "x" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    }
    return NAMED[body] ?? NAMED[body.toLowerCase()] ?? whole;
  });
}

function parseAttributes(source) {
  const attrs = {};
  const pattern = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  for (const match of source.matchAll(pattern)) {
    attrs[match[1]] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return attrs;
}

/** Reads well-formed XML (Office files, OpenDocument). */
export function parseXml(source) {
  const root = { name: "#root", attrs: {}, children: [] };
  const stack = [root];
  const pattern = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*(?:\[[\s\S]*?\])?>|<(\/?)([^\s/>]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>|([^<]+)/g;
  for (const match of source.matchAll(pattern)) {
    const [, cdata, closing, name, rest, selfClosing, text] = match;
    const top = stack[stack.length - 1];
    if (cdata !== undefined) top.children.push(cdata);
    else if (text !== undefined) top.children.push(decodeEntities(text));
    else if (name) {
      if (closing) {
        // Closes the nearest open element with this name; stray ends are ignored.
        for (let i = stack.length - 1; i > 0; i--) {
          if (stack[i].name === name) {
            stack.length = i;
            break;
          }
        }
      } else {
        const node = { name, attrs: parseAttributes(rest), children: [] };
        top.children.push(node);
        if (!selfClosing) stack.push(node);
      }
    }
  }
  return root.children.find((child) => typeof child !== "string") ?? root;
}

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const RAW = new Set(["script", "style", "textarea", "title"]);
const BLOCKS = new Set([
  "p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "table", "tr", "td", "th", "thead", "tbody",
  "tfoot", "pre", "blockquote", "hr", "section", "article", "header", "footer", "nav", "aside", "figure", "dl", "dt", "dd", "form",
]);
// What an opening tag closes when it is still open: <p> before <p>, <li> before <li>, ...
const CLOSES = {
  p: ["p"],
  li: ["li"],
  dt: ["dt", "dd"],
  dd: ["dt", "dd"],
  tr: ["tr", "td", "th"],
  td: ["td", "th"],
  th: ["td", "th"],
  thead: ["tbody", "tfoot", "thead"],
  tbody: ["tbody", "thead", "tfoot"],
  tfoot: ["tbody", "thead"],
};
// The elements a block tag ends a <p> for.
const ENDS_P = new Set([...BLOCKS].filter((name) => name !== "p" && name !== "li" && name !== "td" && name !== "th"));

/** Reads HTML as a browser would, near enough: unclosed <p> and <li>, void tags, raw text. */
export function parseHtml(source) {
  const root = { name: "#root", attrs: {}, children: [] };
  const stack = [root];
  const pattern = /<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|<\?[\s\S]*?>|<(\/?)([a-z][^\s/>]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>|([^<]+|<)/gi;
  const closeUntil = (names, stopAt) => {
    for (let i = stack.length - 1; i > 0; i--) {
      if (stopAt.has(stack[i].name)) return;
      if (names.includes(stack[i].name)) {
        stack.length = i;
        return;
      }
    }
  };
  let match;
  while ((match = pattern.exec(source))) {
    const [, closing, rawName, rest, selfClosing, text] = match;
    const top = stack[stack.length - 1];
    if (text !== undefined) {
      top.children.push(decodeEntities(text));
      continue;
    }
    if (!rawName) continue;
    const name = rawName.toLowerCase();
    if (closing) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].name === name) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    // Close what this tag cannot sit inside.
    if (CLOSES[name]) closeUntil(CLOSES[name], new Set(["table", "ul", "ol"]));
    if (ENDS_P.has(name)) closeUntil(["p"], new Set(["td", "th", "li", "div", "table", "blockquote"]));
    const node = { name, attrs: {}, children: [] };
    for (const [key, value] of Object.entries(parseAttributes(rest))) node.attrs[key.toLowerCase()] = value;
    stack[stack.length - 1].children.push(node);
    if (VOID.has(name) || selfClosing) continue;
    stack.push(node);
    if (RAW.has(name)) {
      // What is inside <script> or <style> is text up to its own end tag, whatever it contains.
      const end = source.toLowerCase().indexOf(`</${name}`, pattern.lastIndex);
      const stop = end < 0 ? source.length : end;
      node.children.push(source.slice(pattern.lastIndex, stop));
      pattern.lastIndex = end < 0 ? source.length : Math.max(source.indexOf(">", end) + 1, stop);
      stack.pop();
    }
  }
  return root;
}

/** The elements among a node's children, optionally only those called `name`. */
export const elements = (node, name) =>
  node ? node.children.filter((child) => typeof child !== "string" && (!name || child.name === name)) : [];
export const element = (node, name) => elements(node, name)[0];
/** Everything written inside a node, with no markup. */
export const textOf = (node) =>
  typeof node === "string" ? node : node ? node.children.map((child) => textOf(child)).join("") : "";
