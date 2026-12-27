import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { applyDetails, readDetails } from "../lib/metadata.js";

const reload = async (doc) => PDFDocument.load(await doc.save(), { updateMetadata: false });

test("filled-in details are written to the PDF", async () => {
  const doc = await PDFDocument.create();
  applyDetails(doc, { title: " Lease – 2026 ", author: "Zoë", subject: "Flat", keywords: "lease, rent" });
  const saved = await reload(doc);
  assert.equal(saved.getTitle(), "Lease – 2026");
  assert.equal(saved.getAuthor(), "Zoë");
  assert.equal(saved.getSubject(), "Flat");
  assert.equal(saved.getKeywords(), "lease, rent");
});

test("the producer and creator are left blank", async () => {
  const doc = await PDFDocument.create();
  applyDetails(doc);
  const saved = await reload(doc);
  assert.equal(saved.getProducer(), "");
  assert.equal(saved.getCreator(), "");
});

test("blank details are left out", async () => {
  const doc = await PDFDocument.create();
  applyDetails(doc, { title: "  ", author: "" });
  const saved = await reload(doc);
  for (const value of [saved.getTitle(), saved.getAuthor(), saved.getSubject(), saved.getKeywords()]) assert.equal(value, undefined);
});

test("a source PDF's details are read, and a PDF without any gives null", async () => {
  const doc = await PDFDocument.create();
  assert.equal(readDetails(await reload(doc)), null);
  doc.setAuthor("Zoë");
  assert.deepEqual(readDetails(await reload(doc)), { title: "", author: "Zoë", subject: "", keywords: "" });
});

test("a subject of (unspecified) counts as none", async () => {
  const doc = await PDFDocument.create();
  doc.setSubject("(unspecified)");
  assert.equal(readDetails(await reload(doc)), null);
  doc.setAuthor("Zoë");
  assert.equal(readDetails(await reload(doc)).subject, "");
});
