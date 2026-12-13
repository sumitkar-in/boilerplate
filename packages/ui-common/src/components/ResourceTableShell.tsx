import { type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import {
  AdvancedDataTable,
  type AdvancedDataTableProps,
  type AdvancedTableColumn,
} from './AdvancedDataTable';
import { Button } from './Button';
import { ConfirmDialog } from './ConfirmDialog';

export interface ResourceTableShellProps<T extends { id: string }>
  extends Pick<
    AdvancedDataTableProps<T>,
    | 'columnFilters'
    | 'onColumnFilterChange'
    | 'dynamicFilters'
    | 'onDynamicFiltersChange'
    | 'sort'
    | 'onSortChange'
  > {
  title: string;
  ariaLabel?: string;
  total: number;
  rows: T[] | null;
  columns: Array<AdvancedTableColumn<T>>;
  createLabel?: string;
  onCreateClick?: () => void;
  emptyMessage?: string;
  toolbarActions?: ReactNode;
  searchPlaceholder?: string;
  searchValue: string;
  onSearchChange: (value: string) => void;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  pendingDelete?: T | null;
  deleteTitle?: string;
  deleteMessage?: string;
  onCancelDelete?: () => void;
  onConfirmDelete?: () => void;
  modalSlot?: ReactNode;
  drawerSlot?: ReactNode;
}

export function ResourceTableShell<T extends { id: string }>({
  title,
  ariaLabel,
  total,
  rows,
  columns,
  createLabel,
  onCreateClick,
  emptyMessage = 'No records found.',
  toolbarActions,
  searchPlaceholder = 'Search…',
  searchValue,
  onSearchChange,
  columnFilters,
  onColumnFilterChange,
  dynamicFilters,
  onDynamicFiltersChange,
  sort,
  onSortChange,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pendingDelete = null,
  deleteTitle = 'Delete record?',
  deleteMessage = 'This action cannot be undone.',
  onCancelDelete,
  onConfirmDelete,
  modalSlot,
  drawerSlot,
}: ResourceTableShellProps<T>) {
  return (
    <section className="boilerplate-view-container" aria-label={ariaLabel ?? title}>
      <div className="ui-page-body">
        <AdvancedDataTable<T>
          data={rows ?? []}
          columns={columns}
          rowKey={(row) => row.id}
          isLoading={rows === null}
          emptyMessage={emptyMessage}
          toolbarActions={
            (toolbarActions || onCreateClick) ? (
              <>
                {toolbarActions}
                {onCreateClick && (
                  <Button variant="primary" size="sm" onClick={onCreateClick}>
                    <Plus size={14} aria-hidden="true" />
                    {createLabel}
                  </Button>
                )}
              </>
            ) : undefined
          }
          searchPlaceholder={searchPlaceholder}
          searchValue={searchValue}
          onSearchChange={onSearchChange}
          columnFilters={columnFilters}
          onColumnFilterChange={onColumnFilterChange}
          dynamicFilters={dynamicFilters}
          onDynamicFiltersChange={onDynamicFiltersChange}
          sort={sort}
          onSortChange={onSortChange}
          pagination={{
            page,
            pageSize,
            total,
            onPageChange,
            onPageSizeChange,
          }}
        />
      </div>
      {modalSlot}
      {onCancelDelete && onConfirmDelete && (
        <ConfirmDialog
          isOpen={Boolean(pendingDelete)}
          title={deleteTitle}
          message={deleteMessage}
          onCancel={onCancelDelete}
          onConfirm={onConfirmDelete}
        />
      )}
      {drawerSlot}
    </section>
  );
}
