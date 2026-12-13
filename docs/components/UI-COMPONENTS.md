# UI Component Catalogue (`libs/ui`)

React + TypeScript, token-driven (CSS variables), themable per tenant via `tenant-config`, WCAG 2.2 AA, keyboard-first, RTL-ready, locale-aware. Every component ships stories for all states (default, hover, focus, disabled, loading, error, empty, RTL, dark) plus unit and axe tests. Status column: **M** = MVP, **G** = Growth, **B** = Business.

## 1. Foundations

| Component / token set | Purpose | Tier |
|---|---|---|
| Design tokens | colour (semantic: surface, text, border, accent, success, warning, danger, info), typography scale, spacing 4-pt, radius, elevation, motion, z-index, breakpoints | M |
| ThemeProvider | light / dark / high-contrast / tenant brand overlay (`--brand-*`), runtime switch | M |
| LocaleProvider | locale, timezone, currency defaults, number grouping (3-3 / 2-3), RTL direction, calendar | M |
| Icon set | single icon system, `aria-hidden` by default, label when interactive | M |
| Layout primitives | `Box`, `Stack`, `Inline`, `Grid`, `Container`, `Divider`, `Spacer`, `AspectRatio` | M |
| Typography | `Heading`, `Text`, `Code`, `Kbd`, `Truncate` with tooltip | M |
| VisuallyHidden, FocusRing, Portal, SkipLink | a11y utilities | M |

## 2. Inputs and forms

| Component | Notes | Tier |
|---|---|---|
| Button, IconButton, ButtonGroup, SplitButton | loading, destructive variant, confirm pattern | M |
| TextInput, TextArea, PasswordInput (strength meter), SearchInput | | M |
| **MoneyInput** | currency-aware, minor-unit string out, locale separators, no float conversion, max digits by currency exponent, negative toggle | M |
| **MoneyDisplay** | locale format, sign/credit styling (Dr/Cr option), tabular figures, compact mode | M |
| **PercentInput / RateInput** | emits basis points or decimal string | M |
| NumberInput / QuantityInput | `NUMERIC(18,4)`-safe string, unit suffix, unit conversion helper | M |
| Select, Combobox (async search), MultiSelect, TagInput | virtualised options, create-new option | M |
| Checkbox, Radio, Switch, SegmentedControl | | M |
| DateInput, DateRangePicker, TimeInput, DateTimeInput | timezone aware, fiscal-period presets, business-day aware | M |
| FiscalPeriodPicker | periods from company calendar (4-4-5, 52/53-week) | G |
| PhoneInput, EmailInput, AddressInput (structured, region-aware) | | M |
| IdentifierInput | validates via identifier-type rules (regex + checksum), masks on blur | M |
| FileUpload / Dropzone | type/size checks, progress, scan status, camera capture on mobile | M |
| RichTextEditor | sanitised JSON doc, mentions, attachments | M |
| FormulaEditor | syntax highlight, autocomplete of component codes, live validation for payroll DSL / custom tax | G |
| SlabTableEditor | contiguous range rows, overlap/gap detection, preview (PT slabs, tax slabs, tiers) | G |
| ColorPicker (brand-safe contrast check) | | M |
| **Form engine** | Zod schema → fields, field arrays, conditional sections, server error mapping, unsaved-changes guard, autosave drafts | M |
| Signature pad | acknowledgements, asset receipts | G |

## 3. Data display

| Component | Notes | Tier |
|---|---|---|
| **DataGrid** | server pagination/sort/filter, virtualisation, column chooser/pinning/resizing, saved views, inline edit, row selection + bulk actions, money columns right-aligned, export CSV/XLSX | M |
| TreeGrid | group tree (COA, org chart levels, locations), expand/collapse with subtotals | M |
| **LedgerTable** | Dr/Cr columns, running balance, opening/closing rows, drill-down links | M |
| **StatementView** | renders report definitions (BS/P&L/cash flow), comparatives, collapsible sections, drill-down | G |
| PivotTable | rows/cols/measures for registers and analytics | B |
| DescriptionList / KeyValue | | M |
| Badge, StatusPill (state machines), Tag, Chip | colour from semantic tokens | M |
| Avatar, AvatarGroup, UserChip | | M |
| Card, StatCard / KPI tile (with delta and sparkline) | | M |
| Timeline / ActivityFeed | field-level history, audit trail rendering | M |
| EmptyState, ErrorState, PermissionDenied, UpgradeRequired | | M |
| Skeleton, Spinner, ProgressBar, ProgressSteps | | M |
| Tooltip, Popover, HoverCard | | M |
| CodeBlock / JSON viewer (diffs for plan versions, rule packs) | | G |
| DiffViewer | before/after for revisions, plan version diff | G |
| Charts (line, bar, stacked, area, donut, burndown, CFD, control chart, ageing buckets) | one charting wrapper, accessible tables behind charts | G |
| Calendar (month/week/day), TeamCalendar, ShiftRoster grid | leave, rosters, maintenance schedules | G |
| Gantt / Timeline | roadmap, maintenance plans | G |
| OrgChart | reporting tree, lazy load | G |
| Map with geofence circle | attendance geofence, asset locations | B |

## 4. Navigation and layout

| Component | Tier |
|---|---|
| AppShell (sidebar, topbar, content, responsive drawer) | M |
| SideNav with entitlement-aware items (`can()`), badges | M |
| TenantSwitcher, CompanySwitcher (accounting), EntitySwitcher (HR) | M |
| Breadcrumbs, Tabs, Stepper / Wizard, Pagination, CommandPalette (⌘K) | M |
| PageHeader (title, actions, status, meta) | M |
| SplitView / MasterDetail, Drawer, ResizablePanels | M |
| GlobalBanner (maintenance, past-due, read-only, impersonation) | M |

## 5. Feedback and overlays

| Component | Tier |
|---|---|
| Modal / Dialog, ConfirmDialog (typed confirmation e.g. `MIGRATE ALL`) | M |
| StepUpAuthDialog (MFA prompt for sensitive actions) | M |
| Toast / Notifier, InlineAlert, Callout | M |
| NotificationCenter (in-app, unread, preferences) | M |
| Approval panel (4-eyes: request, approve, reject, reason) | M |

## 6. Domain components

### Platform / admin
PlanCard, PlanComparisonTable, UsageMeter (soft/hard limit), EntitlementInspector (value + source + reason), FlagRolloutSlider, ProrationPreview, InvoiceView (tax summary by component), PaymentMethodForm (gateway-hosted fields only), SubscriptionTimeline, MigrationWizard + LiveProgress (SSE), AuditChainStatus, TenantHealthCard, RulePackPicker (enable preset with effective date), TaxPresetSelector.

### Tasks
IssueCard, KanbanBoard (WIP limits, swimlanes, drag-drop), BacklogList (rank drag), IssueDetail (fields panel, comments, history tabs), TransitionButton (workflow-aware), TQLEditor (autocomplete), SprintHeader (goal, dates, capacity), BurndownChart, VelocityChart, WorklogDialog, SLAIndicator, AutomationRuleBuilder (trigger → conditions → actions).

### Accounting
VoucherEntryGrid (keyboard-first Dr/Cr lines, ledger autocomplete, live balance indicator, dimension columns), TaxBreakdown (per component, reverse-charge flag, explanation "why this tax"), CustomTaxBuilder (base, rate, compounding graph view, preview), BillAllocationDialog, ReconciliationMatcher (statement vs books, auto-match suggestions), AgeingBuckets, TrialBalanceView, StatementView, ReturnBoxesView (computed boxes with drill-down), EDocumentStatus (submitted/accepted/rejected + QR), FXRateTable, AssetDepreciationSchedule, PeriodLockControl, YearEndCloseWizard.

### HRMS / payroll
EmployeeCard, EmployeeProfileTabs, IdentifierField (masked, reveal with audit + step-up), LeaveBalanceCard, LeaveRequestForm (day/half/hour, calendar preview), ApprovalInbox, AttendanceCalendar, PunchButton (geofence + optional selfie, consent notice), ShiftRoster, SalaryStructureEditor (live wage-definition check, auto-balance), ComponentFormulaEditor, **StatutoryPresetPanel** (PF/ESI/PT/LWF/gratuity/bonus/mediclaim on/off per employee with dates), **PTSlabEditor** (region slabs incl. WBPT preset, special month, annual cap), **MediclaimPolicyEditor** (tiers, split, amortisation preview), PayrollRunDashboard (stages, chunk progress, variance report), PayslipView (YTD, statutory section), TaxDeclarationForm (proof upload), SettlementSheet, OrgChart, RecruitmentPipeline (kanban), ReviewForm (rating scales).

### Asset management
AssetCard, AssetRegisterGrid, AssetDetail (lifecycle pill, custody, coverage, maintenance, history), **TagPreview** (barcode/QR/DataMatrix render), **LabelSheetDesigner** (drag fields, size presets, printer kind), **ScanView** (camera scanner, bulk scan list, haptic feedback, offline badge), RfidReadList, CustodyTransferDialog (with acknowledgement signature), CheckOutDialog (due date), WorkOrderBoard, MaintenancePlanEditor (time/usage/meter), AuditSessionScreen (found/missing/misplaced counters), DisposalDialog (wipe certificate gate), LocationTree, TCOCard.

### Marketing and leads
ConversationInbox (filters, assignment, states), **ChatThread** (window-aware composer, CSW/FEP timer, template picker, media, reactions, typing indicator), TemplateEditor (components, variables mapped to fields, live preview, approval status), MessageTypeBuilders (buttons, list, CTA URL, flow, location request, contact-info request, carousel, catalog), CampaignWizard (segment, variants, schedule, quiet hours, caps, TTL, max price, cost estimate, approval), SegmentBuilder, AutoRuleEditor (trigger → conditions → actions with test console), **FlowBuilder** canvas, UsernameSettings (availability check, suggestions, status), NumberHealthCard (quality, limit tier, throughput), ContactCard (BSUID, @username, masked phone, consent), ContactMergeDialog, **LeadBoard** (Kanban per pipeline, WIP limits, swimlanes), **LeadDetail** (Jira-style header with key and status transitions, tabs: conversation, activity, tasks, files; details panel), LeadListView (saved views, bulk actions), PipelineWorkflowEditor, LeadConvertDialog, FunnelChart, CampaignReport, SpendVsBudget.

## 7. Patterns (documented in Storybook)

Create/edit with drafts; bulk action with preview + confirm; destructive with typed confirmation; approval flows; optimistic update with rollback; offline-first queue (assets PWA); empty → first-run guidance; upgrade-required gate; maintenance page; impersonation banner; error envelope → field errors mapping; money entry and display rules (never floats, locale formats, Dr/Cr).
