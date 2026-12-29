# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

A free public tool. The primary user has a sensitive document (legal, medical, financial) that they will not upload to an online service, and needs to combine, split, reorder or lay out its pages now.

Other uses it serves: office staff splitting scanned batches or building documents from phone photos of receipts and IDs, job seekers merging a CV, cover letter and certificates, and students combining notes and scans.

Desktop first. It must also work well on phones.

## Product Purpose

A privacy-first PDF tool: the safety and privacy of the user's documents come before features. Combine, split, reorder and lay out PDFs and images entirely in the browser, then download the result. Success is that the job gets done without any file leaving the device, including on large documents.

## Positioning

Privacy the user can check for themselves: there is no upload endpoint or server-side processing, the built app's content security policy blocks outside connections, and the browser's Network tab shows no file requests.

## Operating Context

- One workspace handles every task. Added files become pages that can be arranged freely before export.
- Documents can be hundreds of pages long.
- Installable and usable offline after the first load.
- Nothing is final until export. Closing or refreshing the tab loses the loaded files, and the app warns before that happens.

## Capabilities and Constraints

- Input: PDF, JPG, PNG, WebP, SVG (drawn as a picture, not kept as vector), HEIC, DNG (embedded preview), GIF, BMP and AVIF.
- Documents are turned into a PDF in the browser when they are added, and then are handled as any PDF: DOCX, ODT, ODS, ODP, RTF, HTML, Markdown, TXT, CSV, XLSX and PPTX. Text, headings, lists, tables, pictures and links come through; the layout is the app's own approximation, not the original's. Only Latin-script text is drawn (the standard PDF fonts), so other scripts appear as ?, and the file is told about it. Headers, footers, footnotes, charts, diagrams and pictures linked from the web are left out. The old binary formats (.doc, .xls, .ppt), Pages, Numbers and Keynote are refused with a message.
- Page work: select (click, select all or drag a box), reorder by dragging, move to a page number, rotate, delete, set orientation, undo and redo, and a preview with zoom, thumbnails, text search and a full screen view that can hide every control.
- Image work: page size, margins, position, drag and resize with guide lines, adding images on top of a page (one at a time, each with its own layer order), and moving an added image to another page by dragging it onto that page's thumbnail, from the Files list onto a page, or with Move. Both photos and added images can be rotated, flipped, set to any angle, resized in steps or to an exact size in mm or inches, and removed; removing a photo leaves a blank page.
- Export: one PDF, selected pages, or split into several files (ZIP). File names can be composed from snippets. A title, author, subject and keywords can be written into the exported PDFs, starting as those of the first source PDF that has any, or of the one the user picks; they are never stored.
- Text in added images is made selectable by OCR in the browser, English only.
- Password-protected and unreadable files are rejected with a message, and the other files stay loaded.
- Page-level editing only. No rewriting of existing text, form filling or signing.
- An export can carry page numbers and a text or image watermark on every page. The preview shows them, and they are not stored.
- Phones and tablets (under 1024px wide, or a touch screen up to 1366px wide) have their own home page, workspace and preview: actions in a bar at the foot of the screen, bottom sheets for export and moving, image and page tools under the page (beside it from 641px wide), never over it, and swipe (in any direction) and pinch in the preview. Removing a whole file, the page size, margin and image quality settings, and splitting into a ZIP are not on phones or tablets yet.
- Files are never stored. Only settings are kept in the browser: theme, accent colour, file name pattern, which side panel sections are open (the export buttons at its foot included), the state of the cat, and whether the tip about clicking a page has been shown.
- Static export (Next.js), no server, no accounts.
- English only.
- A small cat lives on the page as decoration. It can be paused, put to sleep, hidden or brought back from a menu in the footer (on phones, the home page's). It never blocks the controls, though it passes in front of the header as it jumps in. In the phone workspace it stays in the row above the pages, between the count and "Select all" or "Clear", and never runs or leaps. On tablets it does the same, just after "Select all" or "Clear".

## Brand Commitments

- Name: PDF minikit.
- Statement shown in the app: "Files never leave your device", with a note on how to verify it.
- Free, with no ads, analytics or error tracking.
- A portfolio project first. Open source under the MIT licence.

## Evidence on Hand

No testimonials, user numbers, benchmarks or press exist. Do not invent any.

## Product Principles

1. Nothing leaves the device, and any feature that would need it to is out of scope.
2. Make the privacy claim verifiable, not just stated.
3. Do not lose the user's work by surprise: edits are reversible and the source files are never changed.
4. A sensitive document should be handled predictably: what the preview shows is what gets exported.
5. Stay usable on long documents and large files.

## Accessibility & Inclusion

WCAG 2.2 AA.
