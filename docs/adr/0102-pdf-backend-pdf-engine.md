# ADR 0102: Backend PDF engine

Status: proposed

## Context

Documents were printed with `window.print()` on whatever the screen showed. Prints must carry the company letterhead, look the same everywhere, and never depend on the browser.

## Decision

- One engine in `apps/api/src/core/pdf`. Modules describe a document as data (`PdfDocument`: headings, key values, tables with repeated headers, totals, footer note, watermark) and call `PdfService.render(tenant, doc)`. No HTML, URLs or scripts reach the renderer.
- Library: `pdfkit` pinned to 0.15.2 (0.21 pulls an ESM-only font library that the test runner cannot load) with Noto Sans from `@fontsource/noto-sans` (Latin and Latin Extended; other glyphs draw as `?`). Pure Node, no browser, deterministic output.
- Letterhead on every page: the company name, brand colour and logo from tenant settings (`companyName`, `brandColor`, `logoUrl`, PNG or JPEG data URLs, size capped) and the address, GST and PAN lines from the company profile.
- Limits come from configuration (`PDF_MAX_ROWS`, `PDF_MAX_CELL_CHARS`, `PDF_MAX_BLOCKS`, `PDF_MAX_PAGES`, `PDF_MAX_LOGO_BYTES`); an oversize document is refused with 413 and a message to narrow the report.
- Money is formatted exactly from minor units with the document language (`Accept-Language`, falling back to `PDF_DEFAULT_LOCALE`). Responses are `application/pdf`, `Cache-Control: no-store`, `nosniff`, with a sanitised file name.
- Each module owns its document builders (`prints/`) as pure functions of report data, and exposes `GET .../pdf` beside the data route, under the same permission. The web app opens the PDF through one helper (`openPdf`) and one button (`PdfButton`).
- Rendering is synchronous inside the request, bounded by the limits. Very large reports go to the worker in a later step.

## Consequences

- Adopted so far: accounting (voucher, bill, trial balance, profit and loss, balance sheet), inventory (stock document, transfer or GRN, stock on hand), assets (register, depreciation run), retail (bill, purchase, GRN). Ledger report, day book, ageing, cash flow and the audit trail still need builders.
- A new printable is a builder and a route, not a new rendering path.
