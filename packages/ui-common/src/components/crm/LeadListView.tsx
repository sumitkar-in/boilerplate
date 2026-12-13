import React from 'react';
import { AdvancedDataTable, type AdvancedTableColumn } from "../AdvancedDataTable";
import { MoneyDisplay } from "../Money";
import { StatusPill } from "../StatusIndicators";
import type { LeadItem } from './LeadBoard';

export interface LeadListViewProps {
  rows: LeadItem[];
  total: number;
  page: number;
  pageSize: number;
  loading?: boolean;
  onPageChange: (page: number) => void;
  onSearchChange: (search: string) => void;
  onRowClick?: (lead: LeadItem) => void;
}

export const LeadListView: React.FC<LeadListViewProps> = ({
  rows,
  total,
  page,
  pageSize,
  loading = false,
  onPageChange,
  onSearchChange,
  onRowClick,
}) => {

  const columns: AdvancedTableColumn<LeadItem>[] = [
    {
      key: 'name',
      title: 'Lead',
      render: (r) => (
        <button type="button" onClick={() => onRowClick?.(r)} className="font-medium hover:underline">
          {r.name}
        </button>
      ),
    },
    {
      key: 'company',
      title: 'Company',
      render: (r) => r.company ?? '—',
    },
    {
      key: 'stage',
      title: 'Stage',
      render: (r) => <StatusPill label={r.stageLabel} tone="info" />,
    },
    {
      key: 'value',
      title: 'Value',
      render: (r) => <MoneyDisplay minorUnits={r.valueMinor} currency={r.currency} />,
    },
  ];

  return (
    <AdvancedDataTable
      data={rows}
      columns={columns}
      rowKey={(r) => r.id}
      isLoading={loading}
      pagination={{
        page,
        pageSize,
        total,
        onPageChange,
        onPageSizeChange: () => {},
      }}
      onSearchChange={onSearchChange}
      emptyMessage={'No leads found'}
    />
  );
};
