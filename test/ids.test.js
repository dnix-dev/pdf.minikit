import test from "node:test";
import assert from "node:assert/strict";
import { newId } from "../lib/ids.js";

const SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test("newId makes a version 4 id and never repeats", () => {
  const seen = new Set();
  for (let i = 0; i < 500; i++) {
    const id = newId();
    assert.match(id, SHAPE);
    seen.add(id);
  }
  assert.equal(seen.size, 500);
});

test("newId works where crypto.randomUUID is missing (a plain http address)", () => {
  const real = globalThis.crypto;
  Object.defineProperty(globalThis, "crypto", { value: { getRandomValues: real.getRandomValues.bind(real) }, configurable: true });
  try {
    const ids = new Set(Array.from({ length: 200 }, () => newId()));
    for (const id of ids) assert.match(id, SHAPE);
    assert.equal(ids.size, 200);
  } finally {
    Object.defineProperty(globalThis, "crypto", { value: real, configurable: true });
  }
});

test("newId still returns an id with no crypto at all", () => {
  const real = globalThis.crypto;
  Object.defineProperty(globalThis, "crypto", { value: undefined, configurable: true });
  try {
    assert.match(newId(), SHAPE);
  } finally {
    Object.defineProperty(globalThis, "crypto", { value: real, configurable: true });
  }
});
