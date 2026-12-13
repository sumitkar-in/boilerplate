import React from 'react';
import { ChevronsDownUp, ChevronsUpDown, FolderPlus, Plus } from 'lucide-react';
import { Button } from '../Button';
import { Select } from '../FormControls';
import { SearchBar } from '../SearchBar';

export type AccountNature = 'asset' | 'liability' | 'equity' | 'income' | 'expense';

export interface ChartOfAccountsToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  nature: AccountNature | '';
  onNatureChange: (value: AccountNature | '') => void;
  canConfigure?: boolean;
  onExpandAll?: () => void;
  onCollapseAll?: () => void;
  onNewGroup?: () => void;
  onNewLedger?: () => void;
  labels?: {
    searchPlaceholder?: string;
    allNatures?: string;
    expandAll?: string;
    collapseAll?: string;
    newGroup?: string;
    newLedger?: string;
    natures?: Record<AccountNature, string>;
  };
}

const DEFAULT_NATURES: Record<AccountNature, string> = {
  asset: 'Asset',
  liability: 'Liability',
  equity: 'Equity',
  income: 'Income',
  expense: 'Expense',
};

export const ChartOfAccountsToolbar: React.FC<ChartOfAccountsToolbarProps> = ({
  search,
  onSearchChange,
  nature,
  onNatureChange,
  canConfigure = false,
  onExpandAll,
  onCollapseAll,
  onNewGroup,
  onNewLedger,
  labels = {},
}) => {
  const natureLabels = labels.natures ?? DEFAULT_NATURES;
  const natureOptions = [
    { value: '', label: labels.allNatures ?? 'All natures' },
    { value: 'asset', label: natureLabels.asset },
    { value: 'liability', label: natureLabels.liability },
    { value: 'equity', label: natureLabels.equity },
    { value: 'income', label: natureLabels.income },
    { value: 'expense', label: natureLabels.expense },
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
        <div className="w-64 max-w-full">
          <SearchBar
            value={search}
            onChange={onSearchChange}
            placeholder={labels.searchPlaceholder ?? 'Search accounts or codes…'}
            ariaLabel={labels.searchPlaceholder ?? 'Search accounts'}
          />
        </div>
        <div className="w-40 [&_.ui-field]:mb-0!">
          <Select
            aria-label="Filter by nature"
            value={nature}
            options={natureOptions}
            onChange={(e) => onNatureChange(e.target.value as AccountNature | '')}
          />
        </div>
        <div className="flex items-center gap-1">
          {onExpandAll && (
            <Button variant="ghost" size="sm" onClick={onExpandAll} title={labels.expandAll ?? 'Expand all'}>
              <ChevronsUpDown size={14} aria-hidden="true" />
              <span className="hidden sm:inline">{labels.expandAll ?? 'Expand'}</span>
            </Button>
          )}
          {onCollapseAll && (
            <Button variant="ghost" size="sm" onClick={onCollapseAll} title={labels.collapseAll ?? 'Collapse all'}>
              <ChevronsDownUp size={14} aria-hidden="true" />
              <span className="hidden sm:inline">{labels.collapseAll ?? 'Collapse'}</span>
            </Button>
          )}
        </div>
      </div>

      {canConfigure && (onNewGroup || onNewLedger) && (
        <div className="flex flex-wrap items-center gap-2">
          {onNewGroup && (
            <Button variant="outline" size="sm" onClick={onNewGroup}>
              <FolderPlus size={14} aria-hidden="true" />
              {labels.newGroup ?? 'New group'}
            </Button>
          )}
          {onNewLedger && (
            <Button variant="primary" size="sm" onClick={onNewLedger}>
              <Plus size={14} aria-hidden="true" />
              {labels.newLedger ?? 'New ledger'}
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
