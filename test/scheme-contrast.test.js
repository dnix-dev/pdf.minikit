import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The theme comes from one colour, --accent, and every other colour is mixed from it in
// app/globals.css. This reads the stylesheet, works the mixes out the way the browser does
// (color-mix in oklab), and checks that in every colour scheme and both themes the text, the
// controls and the accent keep their contrast.
const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

/** The custom properties of every block whose selector is exactly `selector`, in order. */
function declarations(selector) {
  const found = {};
  const head = `\n${selector} {`;
  let at = css.indexOf(head);
  while (at >= 0) {
    const body = css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
    for (const m of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) found[m[1]] = m[2].trim();
    at = css.indexOf(head, at + 1);
  }
  return found;
}

// sRGB (0..1 per channel) <-> oklab.
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const fromLinear = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
function toOklab([r, g, b]) {
  const [lr, lg, lb] = [r, g, b].map(toLinear);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromOklab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return lin.map((v) => Math.min(1, Math.max(0, fromLinear(Math.min(1, Math.max(0, v))))));
}
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

/** Splits `a, b(c, d), e` at the commas that are not inside brackets. */
function topLevel(text) {
  const parts = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth--;
    else if (text[i] === "," && depth === 0) {
      parts.push(text.slice(from, i).trim());
      from = i + 1;
    }
  }
  parts.push(text.slice(from).trim());
  return parts;
}

/** The colour (sRGB, 0..1) of custom property `name` in `env`. */
function colour(name, env) {
  const walk = (value) => {
    if (/^#[0-9a-f]{6}$/i.test(value)) return hex(value);
    const ref = value.match(/^var\(--([\w-]+)\)$/);
    if (ref) return colour(ref[1], env);
    const mix = value.match(/^color-mix\((.*)\)$/s);
    assert.ok(mix, `cannot read ${name}: ${value}`);
    const [space, first, second] = topLevel(mix[1]);
    assert.equal(space, "in oklab");
    const [, what, pct] = first.match(/^(.*?)\s+(\d+(?:\.\d+)?)%$/);
    const w = Number(pct) / 100;
    const a = toOklab(walk(what));
    const b = toOklab(walk(second));
    return fromOklab(a.map((v, i) => v * w + b[i] * (1 - w)));
  };
  assert.ok(env[name], `--${name} is not set`);
  return walk(env[name]);
}

const luminance = (rgb) => {
  const [r, g, b] = rgb.map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// Every scheme in the stylesheet, besides the default ink.
const names = [...css.matchAll(/^:root\[data-scheme="(\w+)"\]/gm)].map((m) => m[1]);
const schemes = ["ink", ...names];

/** The custom properties in force for a scheme and a theme, in the order the cascade applies them. */
function envFor(scheme, theme) {
  const env = { ...declarations(":root") };
  if (theme === "dark") Object.assign(env, declarations(":root.dark"));
  if (scheme !== "ink") {
    Object.assign(env, declarations(`:root[data-scheme="${scheme}"]`));
    if (theme === "dark") Object.assign(env, declarations(`:root.dark[data-scheme="${scheme}"]`));
  }
  return env;
}

test("the stylesheet has the seven accent colours", () => {
  assert.deepEqual([...names].sort(), ["blue", "graphite", "maroon", "orange", "pink", "purple", "teal"]);
});

test("a colour scheme sets the accent and nothing else", () => {
  for (const name of names) {
    for (const selector of [`:root[data-scheme="${name}"]`, `:root.dark[data-scheme="${name}"]`]) {
      assert.deepEqual(Object.keys(declarations(selector)), ["accent"], selector);
    }
  }
});

for (const scheme of schemes) {
  for (const theme of ["light", "dark"]) {
    test(`${scheme} scheme, ${theme} theme`, () => {
      const env = envFor(scheme, theme);
      const c = (name) => colour(name, env);
      const need = (a, b, min, what) => {
        const ratio = contrast(c(a), c(b));
        assert.ok(ratio >= min, `${what}: ${ratio.toFixed(2)}:1, needs ${min}:1`);
      };
      need("on-accent", "accent", 4.5, "text on an accent fill");
      need("ink", "page", 7, "ink on the page");
      need("ink", "surface", 7, "ink on a card");
      need("muted", "page", 4.5, "muted text on the page");
      need("muted", "surface", 4.5, "muted text on a card");
      need("muted", "tint", 4.5, "muted text on a tint");
      need("accent-fg", "surface", 4.5, "the accent as text on a card");
      need("accent-fg", "tint", 4.5, "the accent as text on a tint");
      need("accent-fg", "page", 4.5, "the accent as text on the page");
      // The edges are soft by design: they only outline controls that carry their own text or icon.
      need("control", "surface", 1.4, "a control's edge on a card");
      need("line", "surface", 1.1, "a card's border on a card");
      need("well", "surface", 1.1, "a thumbnail well against a card");
      // Drawn over a white page, with white on it: the handles and the badge of a picture.
      assert.ok(contrast(c("on-page"), [1, 1, 1]) >= 4.5, "the accent over a white page");
    });
  }
}

// The dots of the picker show the accent each scheme really gives.
test("each picker dot is the accent of its scheme, in both themes", () => {
  for (const scheme of schemes) {
    for (const theme of ["light", "dark"]) {
      const env = envFor(scheme, theme);
      assert.equal(env[`dot-${scheme}`].toLowerCase(), env.accent.toLowerCase(), `${scheme}, ${theme}`);
    }
  }
});
