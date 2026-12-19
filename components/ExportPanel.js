"use client";

import { useState } from "react";
import { pdfName, splitBaseName } from "@/lib/names";
import { parseRanges } from "@/lib/ranges";

const button =
  "rounded-lg px-3 py-2 text-sm font-medium disabled:opacity-40 pointer-coarse:min-h-11";
const primary = `${button} bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900`;
const secondary = `${button} border border-stone-300 bg-white hover:border-stone-500 dark:border-stone-700 dark:bg-stone-900`;
const field = "mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base lg:text-sm dark:border-stone-700 dark:bg-stone-900";

export default function ExportPanel({ pages, files, selected, busy, onPreview, onExport }) {
  const [name, setName] = useState("merged.pdf");
  const [mode, setMode] = useState("every");
  const [ranges, setRanges] = useState("");
  const [error, setError] = useState("");

  const chosen = pages.filter((page) => selected.has(page.id));
  const disabled = busy || pages.length === 0;

  function split() {
    let groups;
    try {
      groups =
        mode === "every" ? pages.map((_, index) => [index]) : parseRanges(ranges, pages.length);
    } catch (problem) {
      setError(problem.message);
      return;
    }
    setError("");
    const base = splitBaseName(pages, files, name);
    onExport(
      groups.map((group, i) => ({
        name: `${base}-part${i + 1}.pdf`,
        pages: group.map((position) => pages[position]),
      })),
    );
  }

  return (
    <>
      <section className="space-y-2">
        <h2 className="font-medium">Export</h2>
        <label className="block text-sm">
          File name
          <input className={field} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        {chosen.length > 0 && (
          <button type="button" className={`${secondary} w-full`} disabled={busy} onClick={onPreview}>
            Preview selected ({chosen.length})
          </button>
        )}
        <button
          type="button"
          className={`${primary} w-full`}
          disabled={disabled}
          onClick={() => onExport([{ name: pdfName(name), pages }])}
        >
          Export as one PDF
        </button>
        <button
          type="button"
          className={`${secondary} w-full`}
          disabled={busy || chosen.length === 0}
          onClick={() =>
            onExport([{ name: `${splitBaseName(chosen, files, name)}-selected.pdf`, pages: chosen }])
          }
        >
          Export selected as one PDF ({chosen.length})
        </button>
      </section>

      <section className="space-y-2">
        <h2 className="font-medium">Split into files</h2>
        <label className="block text-sm">
          Split by
          <select className={field} value={mode} onChange={(event) => setMode(event.target.value)}>
            <option value="every">Every page</option>
            <option value="ranges">Page ranges</option>
          </select>
        </label>
        {mode === "ranges" && (
          <label className="block text-sm">
            Ranges, one file each
            <input
              className={field}
              placeholder="1-3, 4-7"
              value={ranges}
              onChange={(event) => {
                setRanges(event.target.value);
                setError("");
              }}
            />
          </label>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        <button type="button" className={`${secondary} w-full`} disabled={disabled} onClick={split}>
          Split
        </button>
      </section>
    </>
  );
}
