# PDF minikit: project draft

Dec 18, 2026 · @ndacles.dev

## Overview

PDF minikit is a browser-only PDF app: users drop in PDFs and images, split, merge, reorder and export them, and no file ever leaves their device. There is no upload endpoint, no database and no server-side processing, so the app deploys as a static site (Vercel, Netlify or GitHub Pages).

**Goals**

- Split, merge, reorder and combine PDFs and images entirely in the browser.
- Keep files private: nothing is uploaded, stored or logged.
- Work well on large files without freezing the page.
- Ship as a static site with zero running cost.

**Non-goals for v1**

- Accounts, cloud storage or sharing links.
- Full text editing of existing PDF content (rewriting paragraphs in place).
- Server-side OCR or conversion.

**Privacy promise.** Files are read into browser memory only, processed in the page, and downloaded back to the user. Closing the tab clears everything. The app can state this on its landing page and prove it: the browser Network tab shows no file requests.

## Core features

The core is one idea: every uploaded file becomes a set of page thumbnails on a shared canvas, and the user arranges pages freely before exporting one PDF.

**1. Upload**

- Drag and drop or file picker, multiple files at once.
- Accepts PDF, JPG, PNG and WebP (plus HEIC if a decoder is added later).
- Each file is listed with name, page count and size, and can be removed.
- Protected (encrypted) PDFs are rejected in v1, including ones that open without a password but restrict printing or editing. The app says: “This PDF is protected. Remove the protection and add it again.” Other files stay loaded.

**2. Split PDF**

- Show every page as a thumbnail.
- Split modes: every page as its own file, by page ranges (for example 1-3, 4-7), extract selected pages only, or split in two at a chosen page.
- Output as individual PDFs or a single ZIP.

**3. Merge PDF**

- Combine several PDFs into one, in the order the user sets by drag and drop.
- Reorder, rotate or delete individual pages before merging.

**4. Edit by composing (split first, insert another, then merge)**

- Load PDF A, split it at page N, then insert PDF B (whole or selected pages) at that point.
- Pages sit on one timeline the user can reorder, so “insert B between pages 3 and 4 of A” is a drag or a click on an insert-here marker.
- Nothing is final until the user presses **Export**: all edits are a list of instructions applied once at the end.

**5. Images to PDF pages**

- Add JPG, PNG or WebP files as pages in the same timeline, mixed with PDF pages.
- Page options: fit to A4 or Letter, original image size, margins, portrait or landscape.
- Text inside images becomes selectable and searchable (OCR runs at Export). The page looks the same as the image, with a hidden text layer over it.
- Save everything as a single PDF.

**6. Export**

- One button builds the final PDF in the browser and downloads it.
- File name field, plus a ZIP option when splitting into many files.

## Suggested extra features

These fit the same page-canvas model, so most reuse the thumbnail grid and export step. Priority 1 belongs in v1, 2 in v1.5, 3 later.

| Feature | What it does | Effort | Priority |
| --- | --- | --- | --- |
| Rotate pages | 90, 180 or 270 degrees per page or for all | Low | 1 |
| Delete and reorder pages | Remove or drag pages on the canvas | Low | 1 |
| Extract pages | Pull selected pages into a new PDF | Low | 1 |
| Compress PDF | Re-encode embedded images at lower quality to shrink size | Medium | 2 |
| PDF to images | Render each page to PNG or JPG, optionally as ZIP | Medium | 2 |
| Add page numbers | Stamp 1, 2, 3 in a chosen corner and format | Low | 2 |
| Watermark or stamp | Overlay text or an image on every page | Low | 2 |
| Crop and resize pages | Trim margins or set a target page size | Medium | 2 |
| Insert blank pages | Add spacer pages anywhere | Low | 2 |
| Edit metadata | Change title, author, subject, keywords | Low | 2 |
| Password protect and unlock | Add a password, or unlock a PDF with one the user knows (needs a library such as `@cantoo/pdf-lib`) | Medium | 3 |
| Sign or annotate | Draw a signature, add text, highlights, simple shapes | High | 3 |
| Fill forms and flatten | Fill AcroForm fields, then lock them in | Medium | 3 |
| Redact | Black out areas permanently (must remove the underlying content) | High | 3 |
| OCR for existing scanned PDFs | Make pages of already-scanned PDFs searchable (images added by the user are covered in Images to PDF) | High | 3 |
| Extract text and images | Copy out text or embedded images | Medium | 3 |
| Office and HTML to PDF | Convert documents in the browser | High | 3 |

**Use cases this serves**

- Students: combine lecture notes and scanned photos into one handout.
- Job seekers: merge a CV, cover letter and certificates into one application PDF.
- Admin and offices: split a scanned batch into one file per document; build a single document from phone photos of receipts or IDs.
- Contracts: insert an addendum between pages of an existing agreement, then add page numbers.
- Anyone with sensitive files (legal, medical, financial) who cannot use online tools that upload.

**Quality-of-life extras**

- Undo and redo for every canvas action.
- Keyboard shortcuts and multi-select with Shift or Ctrl click.
- Installable as a PWA so it works offline.
- Dark mode and a mobile-friendly layout.
- Remember the last-used settings in localStorage (settings only, never files).

## User flow and layout

One workspace page handles every task; tools are actions on the page grid, not separate screens.

**Flow**

1. User drops PDFs and images onto the page.
2. Each file is read into memory and its pages appear as thumbnails, grouped by source file with a colour tag.
3. User arranges the pages: drag to reorder, click to select, rotate, delete, or use an insert-here marker to add another file’s pages at that spot.
4. User picks an action: **Export as one PDF**, **Split into files** (by range, every page or selection), or **Extract selected**.
5. The app builds the result in a Web Worker, shows progress, and offers the download.

**Layout**

- Top bar: app name, privacy badge (“Files never leave your device”), Undo and Redo.
- Left panel: file list with add and remove buttons, page counts and sizes.
- Centre: the page canvas, a responsive thumbnail grid with drag handles, page numbers and a source-file colour edge.
- Right panel: context options for the selection (rotate, delete, image fit, split ranges) and the export settings.
- Bottom bar: total page count, estimated output size, and the Export button.
- On phones the side panels become bottom sheets.

## Tech stack

React with Tailwind CSS, two small PDF libraries, an OCR engine and Web Workers cover everything in v1, and the whole app builds to static files.

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | Next.js with static export (`output: 'export'`) | Static output means no server; Next.js matches existing experience |
| Language | JavaScript with JSDoc, or TypeScript if desired | Plain JS is fine; TypeScript is optional and can be added file by file |
| Styling | Tailwind CSS | Fast to build the thumbnail grid and toolbars |
| Build, edit, merge, split | pdf-lib | Copies pages between documents, embeds JPG and PNG, sets page sizes, saves bytes |
| Page thumbnails and preview | pdf.js (pdfjs-dist) | Renders each page to a canvas for the grid |
| Drag and drop reorder | dnd-kit | Accessible sortable grid |
| ZIP downloads | JSZip or fflate | Bundles many split files into one download |
| Heavy work | Web Workers | Keeps the UI responsive during merge and render |
| Image handling | Canvas API | Convert WebP or oversized images before embedding |
| OCR (selectable text) | Tesseract.js (Apache 2.0) | Turns an image into a PDF with a hidden, selectable text layer, entirely in the browser |
| Offline | Service worker (PWA) | Installable, works without network after first load |
| Hosting | Vercel, Netlify or GitHub Pages | Free static hosting |

**Notes**

- pdf-lib handles structure (copy pages, merge, embed images); pdf.js only renders pictures of pages. Using both avoids rebuilding a renderer.
- Later features may need extra WebAssembly libraries (for example compression); load them, and the OCR engine, lazily so v1 stays small.
- Check the current versions and licenses of each library before starting; pdf.js and pdf-lib are open source.

**OCR choice**

Tesseract.js is the chosen OCR engine. The flow is: image → Tesseract.js (one-page searchable PDF) → pdf-lib (merge).

- Self-host the Tesseract.js worker, engine and language files. By default they download from public CDNs, which would show outside requests in the Network tab.
- Load OCR only when a user adds an image, and cache it for offline use.
- Run OCR at Export, on every image page, one page at a time with a progress bar.
- Tesseract.js starts its own Web Worker. In v1, OCR runs only on image files the user adds. Pages from PDFs are copied as they are, including already-scanned ones.
- Camera-style cropping and straightening is not needed.
- Test on about 10 real photos (screenshots, printed pages, receipts) before committing. If accuracy is poor, compare PaddleOCR.
- Not chosen: Scribe.js (AGPL, conflicts with the suggested MIT license) and OCRmyPDF (does not run in the browser).

## Architecture

The whole app lives in the browser tab: a single page-list state drives both the thumbnails and the export.

*Diagram: Files are processed inside the browser tab and never sent to a server (architecture · 6 parts, all inside the browser)*

Files load into memory and become a page list. The canvas edits that list, pdf.js renders its thumbnails, and on export pdf-lib builds the final PDF from the list and hands it to the browser as a download. Both libraries run in Web Workers to keep the page responsive.

**Performance and limits**

- Render thumbnails lazily (only visible pages) at low resolution; render full size only for the preview.
- Hold original file bytes once and reference pages by index, so reordering never copies data.
- Revoke object URLs and release canvases after use to avoid memory leaks.
- Show a progress bar for merges and exports above a few dozen pages.
- Expect comfortable use up to roughly a few hundred pages or a few hundred MB on desktop; confirm with real tests.

## Roadmap

The build runs in five phases with two gates. The MVP gate is passed when split, merge, insert-another-PDF and images-to-PDF (with selectable text) all work end to end. Extras follow launch.

| Phase | What gets built | Done when |
| --- | --- | --- |
| 1. Foundation | Next.js static export, upload, rejecting protected and unreadable files, page thumbnails with pdf.js. A small OCR trial: one image to Tesseract.js, merged with a PDF by pdf-lib. | Pages from several files show as thumbnails, and the trial's text can still be selected in a static build |
| 2. Page tools | Reorder, rotate, delete and select; merge; split by every page or range; extract; ZIP; export in a Web Worker | Split and merge work end to end |
| 3. Compose and images | Insert-here markers, images as pages, page size and margin options, EXIF rotation, photo compression, undo and redo, OCR at Export with progress | Text in an added image can be selected in the exported PDF |
| **MVP gate** | | All four requested tools work end to end |
| 4. Polish and launch | Phone layout, dark mode, basic shortcuts, PWA with OCR files cached, size warnings, privacy note, edge-case tests | Edge cases pass, OCR works offline and no file leaves the device |
| **Launch gate** | | The first public version is live |
| 5. Extras (optional) | Priority 2 features first, then priority 3, including OCR for already-scanned PDFs | Scheduled after launch |

**Where OCR fits**

- **Phase 1:** try it early, because it is the least proven part of the stack. Test accuracy on about 10 real images.
- **Phase 3:** build it into images-to-PDF, for added image files only.
- **Phase 4:** self-host and cache its files, and check memory use on phones.

Phases are in order but have no dates yet.

## Risks and open questions

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Large files (hundreds of MB) exhaust browser memory | Tab crashes, lost work | Render thumbnails lazily, process in a Web Worker, warn above a size limit, free memory after export |
| Encrypted or password-protected PDFs | Cannot be read or merged | Detect on load, reject the file with a clear message and keep the other files; unlocking is a later feature |
| Scanned or malformed PDFs | pdf-lib or pdf.js errors | Catch per-file errors, keep other files usable, show which file failed |
| Phone browsers have less memory | Slow or failing exports on mobile | Lower thumbnail resolution on mobile, cap total pages |
| Images with EXIF rotation | Photos appear sideways | Read orientation and correct it on a canvas before embedding |
| Merging forms, bookmarks and links | Some interactive features can be lost | Drop bookmarks, links and form fields, and say so in the app |
| Users expect real text editing | Disappointment at “edit PDF” | Label v1 as page-level editing; plan annotations later |

**Open questions**

- Domain for PDF minikit (the product name is decided).
- Target date for the first public version.

## Questions to clarify first

These decisions change what gets built. All are answered; the suggested defaults were accepted unless the answer says otherwise.

| # | Area | Question | Suggested default | Your answer |
| --- | --- | --- | --- | --- |
| 1 | Scope | Who is the main user: yourself, the public, or a team? | Public, free tool | Public, free tool |
| 2 | Scope | Is v1 only the four requested tools (split, merge, insert, images to PDF)? | Yes, plus rotate, delete, reorder, extract | Yes, plus rotate, delete, reorder, extract, and OCR for added images |
| 3 | Scope | Should it edit existing PDF content (text, images inside a page)? | No, page-level editing only | No, page-level editing only |
| 4 | Scope | Any need for annotations, signing or form filling in v1? | Not in v1 | Not in v1 |
| 5 | Input | Which file types are accepted: PDF, JPG, PNG, WebP, HEIC, GIF, TIFF? | PDF, JPG, PNG, WebP | PDF, JPG, PNG, WebP |
| 6 | Input | Can users add more files after starting to edit? | Yes, any time | Yes, any time |
| 7 | Input | Is there a limit on number of files or total pages? | Soft warning, no hard block | Soft warning, no hard block |
| 8 | Input | What happens with password-protected PDFs? | Ask for the password, or show a clear error | Reject protected PDFs in v1 with a clear message |
| 9 | Input | What happens with corrupted or unreadable files? | Skip that file, show which one failed, keep the rest | Skip that file, show which one failed, keep the rest |
| 10 | Split | Which split modes are needed: every page, by range, by size, by bookmarks, in two at a page? | Every page, by range, extract selected | Every page, by range, extract selected |
| 11 | Split | Output many files as separate downloads or one ZIP? | ZIP | ZIP |
| 12 | Split | How are split files named? | originalname-part1.pdf, or pages-1-3.pdf | originalname-part1.pdf |
| 13 | Merge | Can pages from different files be interleaved, or only whole files in order? | Pages freely interleaved | Pages freely interleaved |
| 14 | Merge | What happens to bookmarks, links and form fields? | Dropped, and the app says so | Dropped, and the app says so |
| 15 | Merge | Mixed page sizes: keep original sizes or make them uniform? | Keep original, with an option to normalise | Keep original, with an option to normalise |
| 16 | Compose | Where can another PDF be inserted: before, after or between any pages? | Anywhere on the page timeline | Anywhere on the page timeline |
| 17 | Compose | Is “split first, insert, then merge” one continuous canvas or separate steps? | One canvas; export is the only merge step | One canvas; export is the only merge step |
| 18 | Compose | Is undo and redo required? | Yes | Yes |
| 19 | Images | How should an image fit a page: fit to A4, Letter, original size, or custom? | Fit to A4 with a size dropdown | Fit to A4 with a size dropdown |
| 20 | Images | Should the app fix photo rotation (EXIF) and offer margins? | Yes, with small, medium, none margins | Yes, with small, medium, none margins |
| 21 | Images | Compress large photos before embedding? | Yes, with a quality option | Yes, with a quality option |
| 22 | Output | One export file name field, and what is the default name? | merged.pdf | merged.pdf |
| 23 | Output | Keep original PDF quality, or allow reducing size on export? | Original quality by default | Original quality by default |
| 24 | Output | Should metadata (title, author) be kept, cleared or editable? | Cleared by default for privacy | Cleared by default for privacy |
| 25 | UX | Desktop only, or must it also work well on phones? | Both, desktop first | Both, desktop first |
| 26 | UX | Languages: English only, or Filipino and others? | English only in v1 | English only in v1, including OCR |
| 27 | UX | Dark mode and keyboard shortcuts needed? | Dark mode yes, shortcuts basic | Dark mode yes, shortcuts basic |
| 28 | UX | Should work survive a refresh (re-select files) or be lost? | Lost, because files are never stored | Lost, because files are never stored |
| 29 | Privacy | Any analytics or error tracking? Even anonymous counts weaken the privacy promise. | None, or privacy-friendly page counts only | None |
| 30 | Privacy | Which statement goes on the site: “files never leave your device”? | Yes, with a how-to-verify note | Yes, with a how-to-verify note |
| 31 | Performance | Maximum file size and page count to support? | Warn at about 100 MB per file, 300 MB total desktop; 50 MB per file phones | Warn at about 100 MB per file, 300 MB total desktop; 50 MB per file phones |
| 32 | Performance | Work offline as an installable PWA? | Yes, in phase 4 | Yes, in phase 4 |
| 33 | Tech | JavaScript or TypeScript? | JavaScript with JSDoc for now | JavaScript with JSDoc for now |
| 34 | Tech | Which browsers must be supported? | Latest Chrome, Edge, Firefox, Safari | Latest Chrome, Edge, Firefox, Safari |
| 35 | Tech | Web only, or a Tauri desktop version later? | Web first | Web first |
| 36 | Launch | Domain name and hosting? | Vercel, domain TBD | Vercel, domain TBD |
| 37 | Launch | Free forever, ads, donations or paid tier? | Free, no ads | Free, no ads |
| 38 | Launch | Open source the project, and under which license? | Open source, MIT | Open source, MIT |
| 39 | Launch | Is this a portfolio project, a product, or both? | Portfolio project first | Portfolio project first |
| 40 | Launch | Target date or milestone for the first public version? | None yet | None yet |

**Edge cases to test**

- A 500-page PDF merged with 30 photos.
- A scanned PDF with very large images.
- A PDF with mixed portrait and landscape pages.
- A phone photo that is rotated by EXIF.
- Two files with the same name.
- Removing a file after its pages were already arranged.
- Exporting an empty page list.
- A PDF with fonts or annotations that pdf-lib cannot copy.
- Closing the tab during an export.
