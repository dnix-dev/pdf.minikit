import assert from "node:assert/strict";
import { test } from "node:test";
import { fillName } from "../lib/names.js";

test("snippets in a file name are filled in", () => {
  const values = { source: "Invoice.PDF", pages: 12, date: new Date(2026, 0, 5, 9, 7) };
  assert.equal(fillName("{date}_{name}_{time}_{pages}p", values), "2026-01-05_Invoice_09-07_12p.pdf");
  assert.equal(fillName("{other}.pdf", values), "{other}.pdf");
  assert.equal(fillName("  ", values), "merged.pdf");
});
