import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { CSP } from "../lib/csp.js";
import { sizeWarnings } from "../lib/limits.js";

const MB = 1024 * 1024;

test("size warnings depend on the device", () => {
  const files = [{ name: "a.pdf", size: 60 * MB }];
  assert.equal(sizeWarnings(files, "desktop").length, 0);
  assert.equal(sizeWarnings(files, "phone").length, 1);
  const big = [1, 2, 3, 4].map((n) => ({ name: `${n}.pdf`, size: 90 * MB }));
  assert.match(sizeWarnings(big, "desktop")[0], /total over 300 MB/);
});

test("the Vercel header matches the page policy", async () => {
  const config = JSON.parse(await readFile("vercel.json", "utf8"));
  assert.equal(config.headers[0].headers[0].value, CSP);
});
