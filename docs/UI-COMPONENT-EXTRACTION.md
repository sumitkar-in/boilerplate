# UI Component Extraction Checklist

All reusable UI components and Storybook stories live in `packages/ui-common`. Module folders under `apps/web/src/modules/*/components/` only keep thin i18n/API/router wrappers (or library-coupled wrappers like `@dnd-kit/core`, `recharts`, `dompurify`).

## Stories Location
- [x] Move all `*.stories.tsx` from `apps/web/src/stories/` to `packages/ui-common/src/stories/` and update `apps/web/.storybook/main.ts`

## Already Extracted to `packages/ui-common`
- [x] `core`: `ViewToolbar`, `ThemeToggle`, `AppIcon`, `ImpersonationBanner`, `SettingsPanel`, `SettingsSaveBar`
- [x] `accounting`: `RangeBar` -> `DateRangeFilterBar`, `PartySummaryCard`, `BillSummaryTable`
- [x] `calendar`: `CalendarMonthView` -> `CalendarMonthGrid` + `CalendarAgenda`
- [x] `crm`: `RowActions`, `ResourceFormModal` -> `SchemaFormModal`, `CrmCsvActions` -> `CsvActionButtons`, `ActivityForm`, `DealFormModal`, `EntityActivityDrawer` -> `EntityTimelineDrawer`
- [x] `employees`: `ColumnManagerRow` -> `Switch` + `RowActions`
- [x] `notes`: `FilterButton`, `SearchBar`, `TagChip`, `ColorSwatchMenu`, `NoteComposer` -> `NoteComposerModal`, `NoteCard`, `NoteSection`
- [x] `tasks`: `TaskMultiSelect` -> `MultiSelectList`, `TaskFilters` -> `TaskFilterBar`, `ProjectSettingsModal` -> `ProjectSettingsDialog`
- [x] `visitors`: `VisitorFormModal` -> `SchemaFormModal`, `useVisitorColumns` -> `RowActions`

## Extracted Web Module Components
### `departments`
- [x] `DepartmentFormModal.tsx` -> wraps `SchemaFormModal`

### `calendar`
- [x] `CreateEventDialog.tsx` -> extracted `CalendarEventFormModal` into `packages/ui-common/src/components/layout/`

### `bpql`
- [x] `BpqlDataTable.tsx` -> extracted generic `DynamicRecordTable` into `packages/ui-common/src/components/`
- [x] `TableModal.tsx` -> extracted `TableSchemaModal` into `packages/ui-common/src/components/`
- [x] `RowModal.tsx` -> wraps `SchemaFormModal`
- [x] `ChartBuilderModal.tsx` -> extracted `ChartConfigModal` into `packages/ui-common/src/components/`
- [x] `BpqlChartsPanel.tsx` -> extracted `ChartGridPanel` into `packages/ui-common/src/components/`

### `documents`
- [x] `CreateSpaceModal.tsx` -> controlled `Modal` + `Input` wrapper (syncs `SpaceForm` state)
- [x] `DocumentsSidebar.tsx` -> extracted `DocumentTreeSidebar` into `packages/ui-common/src/components/documents/`
- [x] `DocumentInspectorPanel.tsx` -> extracted `DocumentInspectorPanel` into `packages/ui-common/src/components/documents/`
- [x] `DocumentReader.tsx` -> extracted `DocumentPreviewPane` into `packages/ui-common/src/components/documents/`

### `employees`
- [x] `AddCustomFieldForm.tsx` -> extracted `CustomFieldCreator` into `packages/ui-common/src/components/`
- [x] `EmployeeCsvActions.tsx` -> wraps `CsvActionButtons` + Columns button
- [x] `EmployeeColumnManager.tsx` -> extracted `ColumnManagerModal` into `packages/ui-common/src/components/`

### `knowledge-bot`
- [x] `KnowledgeChatPanel.tsx` -> extracted `KnowledgeChatPanel` into `packages/ui-common/src/components/knowledge/`
- [x] `KnowledgeSkillsPanel.tsx` -> extracted `KnowledgeSkillsPanel` into `packages/ui-common/src/components/knowledge/`
- [x] `KnowledgeSourcesPanel.tsx` -> extracted `KnowledgeSourcesPanel` into `packages/ui-common/src/components/knowledge/`

### `accounting`
- [x] `BaseCurrencyCard.tsx` -> extracted `BaseCurrencySelectorCard` into `packages/ui-common/src/components/accounting/`
- [x] `PeriodLockCard.tsx` -> extracted `PeriodLockFormCard` into `packages/ui-common/src/components/accounting/`
- [x] `documents/DocumentFields.tsx`, `documents/ItemsEditor.tsx`, `documents/DocumentForm.tsx` -> extracted `AccountingDocumentForm` + `DocumentItemsTable` into `packages/ui-common/src/components/accounting/`
- [x] `receivables/PartyFormModal.tsx` -> wraps `SchemaFormModal`

### `tasks`
- [x] `TaskModal.tsx` -> extracted `TaskFormModal` into `packages/ui-common/src/components/tasks/`
