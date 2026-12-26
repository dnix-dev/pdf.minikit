import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The colour schemes in app/globals.css must stay readable: text on an accent fill and an
// accent used as text or a line each keep their contrast, in both themes.
const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

/** The custom properties declared in the blocks that start with `selector`, merged. */
function block(selector) {
  const found = {};
  let at = css.indexOf(`\n${selector} {`);
  assert.ok(at >= 0, `no block for ${selector}`);
  while (at >= 0) {
    const body = css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
    Object.assign(found, Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1], m[2]])));
    at = css.indexOf(`\n${selector} {`, at + 1);
  }
  return found;
}

function luminance(hex) {
  const channel = (i) => {
    const v = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const light = block(":root");
const dark = { ...light, ...block(":root.dark") };
// Every scheme in the stylesheet, besides the default ink.
const names = [...css.matchAll(/^:root\[data-scheme="(\w+)"\]/gm)].map((m) => m[1]);
const SCHEMES = { ink: [{}, {}] };
for (const name of names) SCHEMES[name] = [block(`:root[data-scheme="${name}"]`), block(`:root.dark[data-scheme="${name}"]`)];

test("the stylesheet has the seven accent colours", () => {
  assert.deepEqual(names.sort(), ["blue", "graphite", "maroon", "orange", "pink", "purple", "teal"]);
});

for (const [name, [inLight, inDark]] of Object.entries(SCHEMES)) {
  for (const [theme, base, own] of [["light", light, inLight], ["dark", dark, inDark]]) {
    test(`${name} scheme, ${theme} theme`, () => {
      const t = { ...base, ...own };
      // An accent that is not set means "the same as --accent".
      const fg = own["accent-fg"] ?? (base["accent-fg"]?.startsWith("#") ? base["accent-fg"] : t.accent);
      const on = (pair, min, what) => assert.ok(pair >= min, `${what}: ${pair.toFixed(2)}:1, needs ${min}:1`);
      on(contrast(t["on-accent"], t.accent), 4.5, "text on the accent fill");
      on(contrast(fg, t.surface), 4.5, "accent as text on the surface");
      on(contrast(fg, t.tint), 4.5, "accent as text on the tint");
      on(contrast(fg, t.page), 3, "accent as a line on the page");
      if (theme === "light") on(contrast(own["on-page"] ?? t["on-page"], "#ffffff"), 4.5, "the accent drawn over a white page");
    });
  }
}

// The dots of the picker show the accent each scheme really gives.
test("each picker dot is the accent of its scheme, in both themes", () => {
  for (const [name, [inLight, inDark]] of Object.entries(SCHEMES)) {
    assert.equal(light[`dot-${name}`], inLight.accent ?? light.accent, `${name}, light`);
    assert.equal(dark[`dot-${name}`], inDark.accent ?? dark.accent, `${name}, dark`);
  }
});
