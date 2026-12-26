import { htmlToDoc } from "./html.js";

/** Markdown as HTML, which is then laid out like any other web page. Covers what is written most. */

const escapeHtml = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const safeUrl = (url) => (/^\s*(javascript|vbscript):/i.test(url) ? "#" : url.replace(/"/g, "%22"));

function inline(source) {
  const keep = [];
  const hold = (html) => `\u0000${keep.push(html) - 1}\u0000`;
  let text = source;
  // Code and escapes are set aside first, so that nothing inside them is changed.
  text = text.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, __, code) => hold(`<code>${escapeHtml(code.trim())}</code>`));
  text = text.replace(/\\([\\`*_{}\[\]()#+\-.!|~<>])/g, (_, char) => hold(escapeHtml(char)));
  text = text.replace(/<((?:https?:\/\/|mailto:)[^>\s]+)>/g, (_, url) => hold(`<a href="${safeUrl(url)}">${escapeHtml(url)}</a>`));
  // Raw tags that a page may carry are left as they are.
  text = text.replace(/<\/?(?:b|i|em|strong|u|s|del|ins|sub|sup|br|code|kbd|mark|small|span|a)(?:\s[^>]*)?\/?>/gi, (tag) => hold(tag));
  text = escapeHtml(text);
  text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_, alt, src) => hold(/^data:image\//.test(src) ? `<img src="${src}" alt="${escapeHtml(alt)}">` : `<em>${escapeHtml(alt || "picture")}</em>`));
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_, label, url) => `<a href="${safeUrl(url.replace(/&amp;/g, "&"))}">${label}</a>`);
  text = text.replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, "<strong>$2</strong>");
  text = text.replace(/(^|[^\w*])\*(?=\S)([^*]*?\S)\*(?!\w)/g, "$1<em>$2</em>");
  text = text.replace(/(^|[^\w_])_(?=\S)([^_]*?\S)_(?![\w_])/g, "$1<em>$2</em>");
  text = text.replace(/~~(?=\S)([\s\S]*?\S)~~/g, "<del>$1</del>");
  text = text.replace(/( {2,}|\\)\n/g, "<br>\n");
  return text.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[Number(i)]);
}

const LIST_ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w+-]*)/;

function cellsOf(line) {
  let text = line.trim();
  if (text.startsWith("|")) text = text.slice(1);
  if (text.endsWith("|") && !text.endsWith("\\|")) text = text.slice(0, -1);
  return text.split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, "|"));
}

function blocks(lines) {
  const out = [];
  let i = 0;
  const blank = (line) => line === undefined || /^\s*$/.test(line);
  const startsBlock = (line) =>
    FENCE.test(line) || /^ {0,3}#{1,6}\s/.test(line) || RULE.test(line) || /^ {0,3}>/.test(line) || LIST_ITEM.test(line);

  while (i < lines.length) {
    const line = lines[i];
    if (blank(line)) {
      i++;
      continue;
    }
    let match = FENCE.exec(line);
    if (match) {
      const fence = match[1];
      const code = [];
      i++;
      while (i < lines.length && !new RegExp(`^ {0,3}${fence[0]}{${fence.length},}\\s*$`).test(lines[i])) code.push(lines[i++]);
      i++;
      out.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
      continue;
    }
    match = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (match) {
      out.push(`<h${match[1].length}>${inline(match[2])}</h${match[1].length}>`);
      i++;
      continue;
    }
    if (RULE.test(line)) {
      out.push("<hr>");
      i++;
      continue;
    }
    if (/^ {0,3}>/.test(line)) {
      const quote = [];
      while (i < lines.length && /^ {0,3}>/.test(lines[i])) quote.push(lines[i++].replace(/^ {0,3}> ?/, ""));
      out.push(`<blockquote>${blocks(quote)}</blockquote>`);
      continue;
    }
    if (line.includes("|") && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1] ?? "")) {
      const head = cellsOf(line);
      const rows = [];
      i += 2;
      while (i < lines.length && !blank(lines[i]) && lines[i].includes("|")) rows.push(cellsOf(lines[i++]));
      out.push(
        `<table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${rows
          .map((row) => `<tr>${head.map((_, k) => `<td>${inline(row[k] ?? "")}</td>`).join("")}</tr>`)
          .join("")}</tbody></table>`,
      );
      continue;
    }
    match = LIST_ITEM.exec(line);
    if (match) {
      const base = match[1].length;
      const ordered = /\d/.test(match[2]);
      const items = [];
      while (i < lines.length) {
        const item = LIST_ITEM.exec(lines[i]);
        // A different kind of marker (a number after a bullet) starts another list.
        if (item && item[1].length === base && /\d/.test(item[2]) !== ordered) break;
        if (item && item[1].length === base) {
          items.push([item[3]]);
          i++;
        } else if (!blank(lines[i]) && items.length && (item ? item[1].length > base : /^\s{2,}/.test(lines[i]) || !startsBlock(lines[i]))) {
          items[items.length - 1].push(lines[i].replace(new RegExp(`^ {0,${base + 2}}`), ""));
          i++;
        } else if (blank(lines[i]) && LIST_ITEM.test(lines[i + 1] ?? "")) i++;
        else break;
      }
      const html = items
        .map((item) => {
          const task = /^\[([ xX])\]\s+/.exec(item[0]);
          if (task) item[0] = `${task[1] === " " ? "[ ]" : "[x]"} ${item[0].slice(task[0].length)}`;
          // Lines that are indented further make a list inside the item.
          const at = item.findIndex((part, k) => k > 0 && LIST_ITEM.test(part));
          const text = (at > 0 ? item.slice(0, at) : item).join(" ");
          const nested = at > 0 ? blocks(item.slice(at)) : "";
          return `<li>${inline(text)}${nested}</li>`;
        })
        .join("");
      const start = ordered && !/^1[.)]/.test(match[2]) ? ` start="${parseInt(match[2], 10)}"` : "";
      out.push(ordered ? `<ol${start}>${html}</ol>` : `<ul>${html}</ul>`);
      continue;
    }
    if (/^ {4,}\S/.test(line)) {
      const code = [];
      while (i < lines.length && (/^ {4}/.test(lines[i]) || blank(lines[i]))) code.push(lines[i++].replace(/^ {4}/, ""));
      while (code.length && !code[code.length - 1].trim()) code.pop();
      out.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
      continue;
    }
    if (/^\s*<[a-z!/]/i.test(line)) {
      const html = [];
      while (i < lines.length && !blank(lines[i])) html.push(lines[i++]);
      out.push(html.join("\n"));
      continue;
    }
    // A paragraph, which also may be a heading underlined with = or -.
    const para = [line];
    i++;
    while (i < lines.length && !blank(lines[i]) && !startsBlock(lines[i])) {
      if (/^\s*(=+|-+)\s*$/.test(lines[i])) break;
      para.push(lines[i++]);
    }
    const under = /^\s*(=+|-+)\s*$/.exec(lines[i] ?? "");
    if (under && para.length) {
      out.push(`<h${under[1][0] === "=" ? 1 : 2}>${inline(para.join(" ").trim())}</h${under[1][0] === "=" ? 1 : 2}>`);
      i++;
    } else out.push(`<p>${inline(para.join("\n").trim())}</p>`);
  }
  return out.join("\n");
}

export function markdownToHtml(source) {
  // A block of front matter is not part of the text.
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/^---\n[\s\S]*?\n---\n/, "");
  return blocks(text.split("\n"));
}

export function markdownToDoc(source, { title } = {}) {
  const html = markdownToHtml(source);
  const doc = htmlToDoc(`<body>${html}</body>`, { title });
  return doc;
}
