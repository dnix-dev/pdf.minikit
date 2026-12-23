Product summary
Purpose: drop in PDFs and images, arrange their pages freely, then export one PDF, selected pages, or several files in a ZIP.
Key promise: "Files never leave your device." The app shows this and explains how to check it, by watching the Network tab or going offline.
Users: people with a private document, office staff splitting scans, job seekers merging a CV and certificates, and students combining notes.
Principles: nothing is final until export, every edit can be undone, what the preview shows is what gets exported, and it stays usable with hundreds of pages.
Not included: editing existing text, form filling, signing, accounts, ads or analytics. The app is English only.
Accessibility: WCAG 2.2 AA, larger touch targets on touch screens, and keyboard support.
Functionality
Input

Accepts PDF, JPG, PNG, WebP, HEIC, DNG (its embedded preview), GIF, BMP and AVIF, by drag-and-drop or file picker, several files at once.
Files can also be inserted before any specific page, or added "at end".
Duplicate files get a warning with "Add anyway" and "Dismiss".
Protected or unreadable files are rejected with an error message, and the other files stay loaded.
Text in added images is made selectable by OCR in the browser (English only).
Page editing (one shared workspace)

Every file becomes page thumbnails on one grid, and each file has a color dot.
Select pages by click or with a drag-rectangle (marquee), or use Select all / Clear.
Reorder pages by drag-and-drop, or with "Move to page #".
Rotate left or right, delete, and set orientation (Auto, Portrait or Landscape).
Undo and redo.
Keyboard shortcuts: Ctrl/⌘+A select all, Delete, P preview, R and Shift+R rotate, Ctrl/⌘+Z and Shift+Z undo and redo, Esc clear.
Image-specific layout

Page size: A4, Letter, or the original image size.
Orientation: match the image, portrait or landscape.
Images per page: 1, 2, 4 or 6. Images grouped on one page appear as a "sheet card" that can be opened into a frame.
Position: vertical (top, middle, bottom) and horizontal (left, center, right).
Margins: none, small, medium, normal, or custom in mm or inches.
Image quality: best, balanced or smallest file.
Sizing mode: each keeps its size, images follow the PDF pages, or convert all pages to one size.
Per-page overrides: a "Default" option on the page toolbar.
Positioning: images can be dragged and resized from any side, with snap guide lines.
Add image on top of a PDF page: a stamp-style overlay.
Full-page preview (modal or overlay)

Previous and next page, zoom out, zoom in and fit (shows a %), and a "Go to page" field.
Find text with Previous and Next match (↑ ↓). Scanned pages show "no searchable text."
Per-page tools: undo and redo, rotate, orientation, move to position, and add an image.
Can preview only the selected pages, shown as "2 of 5 selected."
Export

File name field with a clear (×) button. Snippet chips can be clicked or dragged into the field: + File name, + Date, + Time, + Page count. The name is remembered.
Export as one PDF (primary button).
Export selected as one PDF (n).
Split into files, as a ZIP: every page, or page ranges (for example "1-3, 4-7").
Preview selected (n).
A progress message and error display. Export runs in a web worker.
UI structure and components
Header: the "PDF minikit" title on the left. On the right, "Files never leave your device" and a theme select (System, Light, Dark).
Drop zone: a large dashed-border area reading "Drop PDFs and images here, or choose files" with the list of accepted formats beneath. It is the main thing on screen before any file is loaded.
Alert banners: amber for duplicates and warnings, red for rejected files, and a floating toast while files are being read.
Workspace (appears once files are loaded). It is a two-column layout on desktop, 1fr plus an 18rem side panel.
Left column:
A sticky page-actions toolbar, a single horizontally-scrolling row on phones: Undo, Redo, Rotate left, Rotate right, orientation select, Add image, images-per-page select, Move to #, Delete, Select all, Clear, and a "N pages, M selected" counter.
A responsive thumbnail grid (auto-fill, minimum 8rem). Each tile has a select checkbox or highlight, a page number, a file color marker, a Preview button, a drag handle and an "insert files here" button. The last cell is "+ Add at end."
Right side panel:
Files list: color dot, name, "N pages · size", and a Remove button.
Page layout: a collapsible section, closed by default, with the image options above.
Export panel: the controls described above.
Mobile: the side panel becomes a bottom sheet. A fixed 4rem bottom bar shows status or progress and a "Files and export" toggle button.
Page preview: a full-screen overlay, described above.
Footer: two collapsible notes. "How your files stay private" explains the privacy claim and how to verify it. "Keyboard shortcuts" is hidden on touch devices.
Empty, loading and waiting states: new illustration and waiting components (Art and Waiting) are currently in progress in your working tree.
Current visual style
A neutral stone palette, with white cards and stone-900 primary buttons that invert in dark mode.
Dashed borders on the drop zone, rounded-lg corners, and small text-sm controls.
Sky blue is used for drag targets.
Amber and red are used for warnings and errors.
The system font is in use, with no custom typography.
The overall look is plain and utilitarian, so there is room for a stronger identity.
