# Task: redesign the UI of PDF minikit

PDF minikit is my existing browser-only PDF/image page organizer, built with Next.js.

## Scope
- Frontend only. No backend, API routes, database, schema, analytics or new network requests.
- Change presentation only. Do not change how files are loaded, edited, OCR'd or exported.
- Keep every existing feature working: drag and drop, marquee select, reorder, rotate,
  undo/redo, keyboard shortcuts, preview, search, page layout options, export and split.

## References (in design/)
- `product-summary.md`: what the app does. It wins over the mockups on behavior.
- `screens/*.png`: the target look and layout.
- `html/*.html`: static mockups for exact spacing, sizes and colors. Reference only:
  do not copy the inline styles or fixed widths into the app.
- `assets/cat.svg` and `assets/cat-animation.css`: the cat and its waiting animation.
- `fonts/`: only there so the mockups render. Use next/font in the app.
- Page contents, file names and counts in the mockups are sample data.
- "Reading 3 files..." in the grid mockup is the loading state, not a permanent element.

## Style
- A sheet of paper on a print table. Flat and calm, not a marketing landing page.
- Fonts: Bricolage Grotesque for the app name and large headings, IBM Plex Sans for UI.
  Load with next/font so nothing is requested from Google at runtime.
- Corners 4px (the mobile bottom sheet has larger top corners). Thin borders.
  Shadow only under the main sheet and overlays.

| Token          | Light   | Dark    |
|----------------|---------|---------|
| page           | #e8e6ee | #15141a |
| surface        | #ffffff | #1f1d27 |
| text           | #211e2b | #f1f0f5 |
| muted text     | #565163 | #b4b0c2 |
| divider        | #d3d0dc | #3a3746 |
| control border | #8d879d | #77718a |
| selection      | #5b45b0 | #b4a2f5 |
| selected fill  | #efecfa | #2a2542 |

- Primary button: background = text color, label = surface color.
- Lilac is for selection, focus, drag targets and small text links only.
- Put tokens in CSS variables / Tailwind theme. Keep System, Light and Dark.
- Page thumbnails and the preview page stay white in both themes, matching the export.

## Home (empty state)
- One large sheet as the drop zone, with crop marks in the corners.
- Left-aligned: "Drop your pages here.", one short line, "Choose files", accepted formats.
- The black-and-white cat sits on the top edge of the sheet.
- Footer: "Files never leave your device. Turn off your Wi-Fi and try it." and
  "How to check this". Keep the keyboard shortcuts note (hidden on touch devices).
- No feature cards, gradients, icon tiles or centered hero.

## States not mocked
Duplicate warning, rejected file, export progress and error, drag target, image sheet card,
expanded page layout, "no searchable text". Keep their current behavior and restyle them
with the same tokens. Warnings stay amber and errors red, readable in both themes.

## Other
- Check my Art and Waiting components first and reuse them for the cat and loading states.
- Animate the cat only while waiting, and respect prefers-reduced-motion.
- WCAG 2.2 AA, visible focus, touch targets at least 44px on touch screens.
- Selection must not rely on color alone (keep the checkbox or a check mark).
- Mobile: bottom sheet for files and export, fixed bottom bar, no horizontal page scroll.
- Only the mobile grid is mocked in dark; apply the dark tokens to the other mobile screens.
- The grid must stay smooth with 200+ pages.

## Process
1. Read the code and design/ first, then show me a short plan and wait for my OK.
2. Build in this order: tokens and fonts, home, grid and toolbar, side panel, preview, mobile.
3. After each step, run lint and build, and tell me what to check.
4. At the end, test offline with a PDF, a HEIC image and a scanned image (OCR),
   and report anything that tries to load from the network.
