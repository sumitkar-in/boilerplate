# Responsive audit: web app, 31 December 2026

Status: done, two passes. Branch `fix/web-responsive`.

## Method

- Every signed-in route the web app declares (199: core pages, tenant settings and all 23 modules' `routes.tsx`), plus `/login` and `/accept-invite`: 201 routes.
- Widths 320, 375, 390, 430 (phones), 768, 1024 (tablet), 1280, 1440 (desktop), rendered in headless Chromium with Playwright against a local tenant with every feature on and the CRM, accounting and inventory demo data.
- Measured per route and width: content wider than its container, whether scrolled or clipped (the shell clips page overflow with `overflow-x: clip` and `.ui-page-body` scrolls, so the page itself never shows a scrollbar; the check finds the overflow inside); text under 12px; tap targets under 32px on phones. Data tables that scroll inside their own wrapper, and kanban boards, are deliberate and not counted.
- Screenshots of every route at every width before and after; contact sheets reviewed by eye for wrapping, hierarchy and cut-off controls the numbers miss.

## Findings and fixes

| # | Issue | Where | Widths | Fix | Status |
|---|-------|-------|--------|-----|--------|
| 1 | Table pager wider than its card: "1-6 of 6" wraps one word a line, page-size select cut to "50 / pag", last page button off the edge, 28px buttons | `AdvancedDataTable` footer, 78 routes | 320-430 | Mobile first: count and page size on one line, page buttons on a full-width line at 40px; original single row from 768px | Done |
| 2 | Module menu bar wraps to 4-5 rows of 11px, ~24px-tall chips above a select that already lists every page | `ModuleMenuBar`, every module page | 320-430 | Below 768px only the full-width "Go to section" select (native picker); chips from 768px as before | Done |
| 3 | Menu and notification buttons 30-32px | App shell topbar, all pages | <=820 | 40px | Done |
| 4 | Header button rows do not wrap; buttons run off the edge | Attendance roster, team, shifts, devices; leave setup; notifications; payroll settings and run actions; loans account; people profile; accounting foreign currency; menu order | 320-1024 | `flex-wrap` | Done |
| 5 | Coupon form is a fixed 5-column grid | Retail settings | 320-430 | 2 columns on phones, 5 from 768px | Done |
| 6 | Tabs squeeze, then push the whole page sideways | Shared `Tabs` (`NavigationLayout`), e.g. accounting documents | 320-430 | Tab strip scrolls inside itself; tabs keep their width | Done |
| 7 | Project header links row 806px wide | Tasks | 320-1024 | `flex-wrap` | Done |
| 8 | Month grid loses Saturday and Sunday | Calendar | 320 | Container query on the picker card: 36px days, the library's 44px once seven fit | Done |
| 9 | CSV buttons group does not wrap | Employees and people toolbars | 320-390 | `flex-wrap` | Done |
| 10 | Editor and preview need ~850px side by side; preview clipped | Menu order | 768-1024 | One column by default, two from 1100px | Done |
| 11 | 14-item section list fills the first screen before any content | Tenant settings | <=720 | Sections as one scrolling row; active section kept in view | Done |
| 12 | Fields under 16px: iOS Safari zooms the page on focus | All forms | <768 | 16px fields on phones, compact sizes from 768px | Done |
| 13 | Floating chat button covers the last row | All pages | <=820 | 88px bottom padding on page content | Done |
| 14 | Editor rows and form rows do not wrap | Retail prices, register, insights, printer, payment links; attendance capture settings | 320-430 | `flex-wrap` | Done |
| 15 | Events panel grows to its table's width (column layout kept `align-items: flex-start`) | Calendar | 320-768 | Stretch in the column layout | Done |
| 16 | Filter tabs clipped in a fixed-width column | Notes | 768 | Tabs column sized to its content; search gives way first | Done |
| 17 | Page-supplied button groups in the table toolbar do not wrap | Accounting branches, people profiles and others | 320-390 | Toolbar groups wrap | Done |
| 18 | Permission keys without spaces overflow their checkbox | Tenant API keys | 430-1440 | `overflow-wrap: anywhere` | Done |
| 19 | "1 / 1" wraps a character a line | Attendance roster pager | all | Row wraps, page number stays on one line | Done |
| 20 | Header actions do not wrap | Onboarding journey detail | 320-390 | `flex-wrap` | Done (second pass) |
| 21 | Space title and actions push the top bar sideways | Documents page view | 320-430 | Top bar wraps; actions may shrink | Done (second pass) |
| 22 | Long schema name overflows the tenant title | Super admin, tenant detail | 320-430 | `overflow-wrap: anywhere` | Done (second pass) |
| 23 | Floating chat button sits on top of open dialogs and drawers (same `z-index` 1000, later in the document), covering Save | Every dialog | all | Chat button at 990, under overlays and above page content | Done (second pass) |
| 24 | Dialog close button 30x30 on phones | Every dialog (84 opened) | <768 | 40px on phones, 30px from 768px | Done (second pass) |
| 25 | Table pager inside a dialog 259px in a 286px body | Accounting payment batch dialog | 320 | Phone pager buttons 36px with 4px gaps (still over 32px) | Done (second pass) |
| 26 | Supplier, bill no. and date in 3 columns: "Cho", "12/:" | Retail new purchase dialog | 320-430 | One column on phones, 3 from 640px | Done (second pass) |
| 27 | Single-column grid takes its width from a wide table, so the page scrolls sideways | People headcount (once there is data); same latent pattern in 8 more grids (POS, counter, sprints, accounting dashboard, ratios, reports, GRN lots) | 320-430 | `grid-cols-1` (`minmax(0,1fr)`) below the breakpoint | Done (second pass) |
| 28 | Tenant list on phones shows only Slug and Status; users, created date and Open / Suspend / Delete are off-screen in the table's sideways scroll; toolbar breaks into three ragged rows. On tablets the actions stack three high | Super admin, tenants | 320-1279 | Opt-in `.table-stack-mobile`: each row a card (slug and full schema name, labelled lines, 40px action buttons); toolbar in two rows. Tablets: actions column 232px, no 780px table minimum. 1280+ unchanged (pixel-identical) | Done |
| 29 | Menu order on phones: "Shown" drops under each item, badge wraps into a circle, header buttons on ragged rows, 34px drag handle that scrolls the page on touch | Super admin and tenant menu order | 320-720 | Row is handle, label, toggle on one line (decorative icon dropped on phones); 40px handle with `touch-action: none` for touch dragging; badge nowrap; header buttons share a row when they fit | Done |
| 30 | Drawer links 281x26px, too small to tap; only the visible 768px+ sidebar had been measured | Phone drawer, every page | <=820 | 40px rows in the drawer, desktop sidebar unchanged | Done (dark-theme pass) |
| 31 | Chat button drawn over the open drawer | Phone drawer | <=820 | Drawer and its backdrop at 995/994: above the chat button, below dialogs | Done (dark-theme pass) |
| 32 | Filter fields keep desktop widths, so dates read "mm/dd/yyy" under the calendar icon and selects cut their label ("Choose a bank accou") | Inline filter forms (cash book, balance sheet, reconciliation and others); accounting receivables, payables, ageing; inventory near expiry and settings; asset depreciation and locations | 320-430 | Inline form fields take the row on phones, 200px share from 768px; fixed field wrappers `w-full md:w-NN` | Done (dark-theme pass) |
| 33 | Branch, cashier and status selects float alone mid-row in table toolbars | Retail bills, advances, purchases, returns, online orders; members and others | 320-430 | Toolbar actions take a full row on phones and selects fill it | Done (dark-theme pass) |
| 34 | Knowledge bot Send button under the floating chat button (full-height page, nothing scrolls) | Knowledge bot | <=820 | Composer keeps 76px clear on the right | Done (dark-theme pass) |
| 35 | "Sign out everywhere else" squeezes the heading | Security settings | 320-430 | Row wraps | Done (dark-theme pass) |
| 36 | Retail defaults in two columns: "Main Warehous" | Retail settings | 320-430 | One column on phones, two from 640px | Done (dark-theme pass) |

## Not changed, by decision

- Desktop (1024px and up) layouts were already sound and keep their design. The only changes there are the menu order page at 1024 (item 10) and three desktop bugs listed under Verification.
- Checkboxes sit above their labels (global `label` is a column). It is the same on desktop, so it is the existing design.
- Data tables keep horizontal scrolling inside their wrapper on phones, with the first columns visible: the accepted pattern for wide records.
- Sidebar section labels at 10px are inside the off-canvas drawer and stay as designed.

## Verification

Full rerun of all 201 routes at all 8 widths after the fixes.

Routes with content wider than its container (deliberate scroll areas excluded: data tables, kanban boards, tab strips, the settings section row):

| Width | 320 | 375 | 390 | 430 | 768 | 1024 | 1280 | 1440 |
|-------|-----|-----|-----|-----|-----|------|------|------|
| Before | 91 | 11 | 9 | 6 | 6 | 3 | 1 | 1 |
| After | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Tap targets under 32px on phones: 2,188 at 320px before, 311 after. What remains is checkboxes inside their labels (the label text is the target), inline text links (exempt under WCAG 2.2 target size), and 32x18 toggle switches.

Desktop, pixel comparison of every route at 1280 and 1440 against the baseline: the only differences are live data (timestamps, chart values) and three things that were broken on desktop too:

- Table pager: the page buttons had been squeezed below their 28px to about 16px, the last one cut off; they now get their full size and the page-size select gives up the width.
- Tasks header at 1280: links were crushed onto two lines each and "New task" was cut off at the edge; the row now wraps.
- Long permission keys on API keys now wrap inside their box.

Quality gate (re-run after the second pass): `pnpm lint` (0 errors; existing warnings only, 1,217 in `apps/api` and 3 in web files this change does not touch), `pnpm build`, `pnpm --filter api test` (213 suites, 1,168 tests) all pass.

Before and after screenshots: `2026-12-31-responsive/` next to this file.

## Second pass

Covered what the first pass skipped, with a seeded super-admin and detail records (employees with an HR profile, a loan account, a payroll run, an onboarding journey, a docs space and page, a task and a task form):

- 12 detail and nested routes (loan account, payroll run, people profile, onboarding journey, documents space and page, task, task form, sales documents), 4 super-admin routes, 3 public routes (`/forms/:slug`, `/accept-invite`, `/login`). Before and after with the fixes stashed: detail and super-admin routes 0 overflow after; tap targets under 32px at 320px went from 107 to 22 (detail) and 26 to 14 (super admin).
- Dialogs: the audit clicked each page's New, Add, Create, Import, Enrol or Check in buttons (never approve, post, delete, lock or pay) on all 211 routes: 113 buttons, 84 dialogs, 13 file pickers, 16 inline forms or direct actions. Each dialog measured at all 8 widths for its width against the screen, content wider than the dialog, the last action reachable and off-edge buttons. After the fixes: 0 issues at every width, and the only small targets left in dialogs are 32x18 switches and borderless search inputs inside a bordered field.
- Full page audit re-run on the final code: 0 non-table overflow on all 211 routes at every width.
- Desktop: the pages touched in the second pass compared pixel by pixel at 1280 and 1440; the only differences are data (the seeded employees add a salesperson field to POS and counter).

Screenshots: `dialogs-320.png` (chat button over a dialog; purchase dialog fields).

## Dark-theme pass

All 211 routes again at 390px in the dark theme (the theme users see in the screenshots that prompted it), plus the open phone drawer at 398px. Each module's contact sheet reviewed by eye, and three new checks:

- Bright boxes left from the light theme: none.
- Text contrast: primary buttons are white on `#35abc0` at 2.71:1 in both themes, under the 4.5:1 WCAG AA minimum for 12-13px text. This is the brand accent, so it is reported, not changed. Coloured badges flagged by the first version of the check were a false positive (`oklch()` colours); they use light text on a tint in dark mode.
- Fields too narrow for their own text: 17 on 15 routes before, 6 after; the 6 are long placeholders, a long URL and a long task title, normal truncation on a phone.

Full audit re-run after the fixes: 0 non-table overflow at all 8 widths; desktop (1280, 1440) identical apart from data and the sidebar's module list loading later in one run.

## Not covered

- Real devices: this is headless Chromium. iOS Safari specifics (focus zoom, `100svh`) were fixed by rule, not observed on a device.
- Helpdesk tickets and some other detail records were audited empty. Edit dialogs (opened from row actions) and second-level dialogs were not opened; they reuse the same `Modal`, so fixes 23-25 apply to them.
- `/login/2fa` redirects to `/login` without a half-finished sign-in, so it was not rendered.
- Product issue seen, not fixed (not responsive): the people profile page renders blank when the employee has no HR profile (the API answers 404 and the page shows no message or way to create one).
- `/departments` and `/employees` are not routes; they fall back to the dashboard.
