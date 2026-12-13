# Page Layout, Padding & Alignment Audit

Audit of all pages in `apps/web/src/core/pages/` and `apps/web/src/modules/*/pages/` for consistent outer containers, padding, alignment, and no redundant nested cards.

## Core Pages
| Page | Container | Padding / Alignment | Status |
| --- | --- | --- | --- |
| `AcceptInvitePage.tsx` | `auth-page` / `auth-card` | Centered auth card | [x] Done |
| `LoginPage.tsx` | `auth-page` / `auth-card` | Centered auth card | [x] Done |
| `TwoFactorVerifyPage.tsx` | `auth-page` / `auth-card` | Centered auth card | [x] Done |
| `DashboardPage.tsx` | `page` / `page-header` | `max-width: 1180px`, `gap: 20px` | [x] Done |
| `AdminTenantsPage.tsx` | `boilerplate-view-container` + `AdvancedDataTable` | Standard table view | [x] Done |
| `AdminTenantPage.tsx` | `boilerplate-view-container admin-tenant-page` | Dedicated header & body padding | [x] Done |
| `MembersSettingsPage.tsx` | `boilerplate-view-container` + `AdvancedDataTable` | Standard table view | [x] Done |
| `MenuOrderPage.tsx` | `boilerplate-view-container menu-order-page` | Drag list & preview alignment | [x] Done |
| `RolesSettingsPage.tsx` | `boilerplate-view-container` + `roles-settings-header` | Role matrix padding & alignment | [x] Done |
| `SecuritySettingsPage.tsx` | `security-page` | `max-width: 1040px`, `gap: 16px` | [x] Done |
| `settings/TenantSettingsLayout.tsx` | Settings layout | Consistent section padding | [x] Done |

## Accounting Pages
| Page | Container | Padding / Alignment | Status |
| --- | --- | --- | --- |
| `ChartPage.tsx` | `<section>` + `TreeGrid` | Removed outer `boilerplate-view-container` double-card | [x] Done |
| `DocumentsPage.tsx` (accounting) | `flex flex-col gap-4` + `Card` | Clean card stack without outer double-card | [x] Done |
| `PartiesPage.tsx` | `boilerplate-view-container` + `AdvancedDataTable` | Standard table view | [x] Done |
| `DayBookPage.tsx` | `boilerplate-view-container` + summary strip + `AdvancedDataTable` | Replaced nested `Card` with flush summary strip | [x] Done |
| `LedgerReportPage.tsx` | `boilerplate-view-container` + summary strip + `AdvancedDataTable` | Replaced nested `Card` with flush summary strip | [x] Done |
| `PeriodsPage.tsx` | `flex flex-col gap-4` + `Card`s | Removed outer `boilerplate-view-container` double-card | [x] Done |
| `TrialBalancePage.tsx` | `flex flex-col gap-4` + `RangeBar` + `Card` | Removed outer `boilerplate-view-container` double-card | [x] Done |
| `VoucherTypesPage.tsx` | `<section>` + `Card` | Removed outer `boilerplate-view-container` double-card | [x] Done |

## Module Pages
| Page | Container | Padding / Alignment | Status |
| --- | --- | --- | --- |
| `bpql/BpqlPage.tsx` | `bpql-page` | `gap: 14px`, header, tabs & content | [x] Done |
| `calendar/CalendarPage.tsx` | `page calendar-page` | Toolbar, calendar grid & agenda padding | [x] Done |
| `crm/AccountsPage.tsx` / `ContactsPage.tsx` / `DealsPage.tsx` / `LeadsPage.tsx` | `ResourceTablePage` (`bvc` + `AdvancedDataTable`) | Standard table view | [x] Done |
| `crm/PipelinePage.tsx` | `boilerplate-view-container` | Added `p-4 flex flex-col gap-4` & aligned toolbar row | [x] Done |
| `crm/SetupPage.tsx` | `flex flex-col gap-4` + `ResourceTablePage`s | Added `gap-4` between Pipelines & Stages tables | [x] Done |
| `departments/DepartmentPage.tsx` | `boilerplate-view-container` + `AdvancedDataTable` | Standard table view | [x] Done |
| `documents/DocumentsPage.tsx` | `documents-page` | 2-column grid with `DocumentTreeSidebar` & reader | [x] Done |
| `employees/EmployeePage.tsx` | `boilerplate-view-container` + `AdvancedDataTable` | Standard table view | [x] Done |
| `knowledge-bot/KnowledgeBotPage.tsx` | `knowledge-page` | 2-column grid (`340px 1fr`, `gap: 16px`) | [x] Done |
| `notes/NotesPage.tsx` | `boilerplate-view-container notes-keep-view` | Notes grid padding & alignment | [x] Done |
| `tasks/TasksPage.tsx` | `tasks-page` | `gap: 14px`, header, filters & board/list | [x] Done |
| `tasks/TaskDetailPage.tsx` | `task-detail-page` | `max-width: 1200px`, `gap: 16px` | [x] Done |
| `tasks/SprintPage.tsx` | `tasks-sprints-page` | 2-column grid, `gap: 16px` | [x] Done |
| `visitors/VisitorPage.tsx` | `boilerplate-view-container` + `AdvancedDataTable` | Standard table view | [x] Done |
