# PDF minikit

A privacy-first web app to merge and split sensitive and confidential PDFs, such as contracts, IDs, medical and financial papers. Everything runs in your browser, and nothing is uploaded to a server. **Your files never leave your device.**

Combine, split, reorder and lay out PDFs, images and documents in your browser, then download the result as one PDF or as several files in a ZIP.

## Privacy and safety

- **Nothing is uploaded.** There is no upload endpoint and no server-side processing. Files are read and processed inside the browser tab.
- **No account and no analytics.**
- **Outside connections are blocked.** The built app's content security policy stops the page from connecting to other sites.
- **Files are not kept.** Closing or refreshing the tab clears them, and your originals are never changed. Only settings are kept in the browser.
- **Check it yourself.** Watch the Network tab in the browser's developer tools while you export, or turn off your connection and keep working. After the first visit the app works offline. Reading text in images offline needs one image added while online first.

Before you share an export, check its title, author, subject and keywords: they start as a source PDF's own. The site's host can see that you visited, as with any website, but not your files.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/workspace-dark.png"><img alt="The workspace, with page numbers and a watermark on every page and two pages selected" src="docs/screenshots/workspace.png"></picture>

## What it does

- **Add anything.** PDF, JPG, PNG, WebP, SVG, HEIC, DNG (its embedded preview), GIF, BMP and AVIF. Documents (DOCX, ODT, ODS, ODP, RTF, HTML, Markdown, TXT, CSV, XLSX and PPTX) are turned into a PDF in the browser when you add them, and from then on they are pages like any other.
- **Work on pages.** Select with a click, Select all or a dragged box. Reorder by dragging, move to a page number, rotate, delete, set the orientation, and undo and redo.
- **Lay out images.** Choose the page size and margins, place an image, drag and resize it with guide lines, and add images on top of any page, each with its own layer order. An added image can be moved to another page by dragging it onto that page, or with **Move**.
- **Adjust images.** Rotate and flip an image, set any angle, step its size up or down, or type an exact width and height in mm or inches (the ruler beside **Size**). The position diagram is shaped like the page and keeps to its margins. Removing a photo from its page leaves a blank page. A flipped photo's text is no longer searchable in the export.
- **Preview before you export.** Zoom, thumbnails, text search, a full screen view, and a clear display that hides every control. What the preview shows is what gets exported.
- **Number and mark pages.** Page numbers (bottom centre, bottom right or top right, with or without the total) and a diagonal text watermark, an image watermark of the size and strength you choose, or both, on every page, shown on the thumbnails and in the preview. Thumbnails draw the number larger than it will be, so that it can be read. Latin characters only. Numbers start at 1 in each exported file, and neither setting is remembered.
- **Export.** One PDF, the selected pages, or several files in a ZIP (on larger screens). The export buttons at the foot of the side panel fold to save room. File names can be built from snippets, and you can set the PDF's title, author, subject and keywords, which start as a source PDF's own. With several PDFs, you pick which one.
- **Make it yours.** A light, dark or system theme, and eight accent colours (ink, blue, purple, orange, pink, maroon, teal and graphite). The whole colour scheme follows the accent you pick.
- **Search scanned images.** Text in added images is made selectable by OCR in the browser (English only).

### On a phone or tablet

Phones and tablets get their own layout (screens under 1024px wide, and touch screens up to 1366px):

- **Pages** are in two columns. Tap to select, double-tap to preview, and drag a page by its handle to reorder it. The actions for the selected pages are in a bar at the foot of the screen.
- **Export** is in the same bar, with a sheet for the file name, the PDF's details, page numbers and the watermark.
- **The preview** fills the screen. Swipe left or up for the next page, right or down for the one before, and pinch to zoom. A tablet, or a phone held sideways, keeps the image tools beside the page. On a phone, **Layout** opens them under it, with **Adjust**, **Position** and **Page** tabs; rotating the page and setting its orientation are under **Page**. While they are showing, a picture drags and resizes at once; otherwise tap it first.

Removing a whole file, the page size, margin and image quality settings, and splitting into a ZIP are not on phones or tablets yet.

| Preview | Full screen |
| --- | --- |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/preview-dark.png"><img alt="The preview with the page tools" src="docs/screenshots/preview.png"></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/fullscreen-dark.png"><img alt="Full screen, with one toolbar" src="docs/screenshots/fullscreen.png"></picture> |

Page numbers and a watermark are set in the side panel:

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/numbers-dark.png"><img alt="The page number and watermark settings, with the pages showing both" src="docs/screenshots/numbers.png"></picture>

The app has light and dark themes, and these screenshots follow your GitHub theme.

## Limits

- Page-level editing only. Existing text is not rewritten, and forms are not filled or signed.
- Password-protected and unreadable files are refused with a message, and the other files stay loaded.
- Converted documents are the app's own approximation of the original layout. Only Latin-script text is drawn, so other scripts appear as `?`, and you are told. Headers, footers, footnotes, charts and pictures linked from the web are left out. The old binary formats (`.doc`, `.xls`, `.ppt`) and Pages, Numbers and Keynote files are refused.
- Nothing is stored. Closing or refreshing the tab loses the loaded files, and the app warns before that happens. Only settings are kept in the browser.
- English only.

## Run it

You need Node.js 22.13 or newer.

```sh
npm install
npm run dev      # http://localhost:3000
npm test         # the unit tests
npm run build    # a static site in out/, with the offline worker
```

The build is a static export (Next.js), so `out/` can be served from any static host. There is no server and there are no accounts.

### Settings

| Variable | Use |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | The address the site is served from, for the canonical link and the share previews. Defaults to `https://pdf.ndcls.dev`. |
| `NEXT_PUBLIC_BASE_PATH` | Set it, for example to `/pdf-minikit`, when the app is hosted under a subfolder. Leave it unset at the root of a domain. |

### Deploying to Vercel

Import the repository, and Vercel builds it with `npm run build`. [vercel.json](vercel.json) sets the content security policy, redirects the old `/pdf` address to `/`, and serves the Google verification file at its `.html` address. Add your domain under the project's Domains settings.

## How it is put together

| Folder | Holds |
| --- | --- |
| `app/` | The page, the metadata and structured data, `robots.txt`, the sitemap, the manifest, the icons and the share images |
| `components/` | The workspace, the preview, the page tiles and the controls |
| `lib/` | Page and layout logic, the PDF building, the OCR, and `convert/` for the document formats |
| `public/` | The install icons and the Google Search Console verification file, which has to stay |
| `scripts/` | The asset copy and the offline worker build |
| `test/` | Unit tests, run with `node --test` |

`PRODUCT.md` describes who the app is for and what it promises.

## How it was built

Built with AI assistance: I directed the features, design and privacy decisions, and used an AI coding tool to write much of the code.

## Licence

MIT. See [LICENSE](LICENSE).

The fonts have their own licence, the SIL Open Font License: [Bricolage Grotesque](app/fonts/OFL-bricolage-grotesque.txt) and [IBM Plex Sans](app/fonts/OFL-ibm-plex-sans.txt).
