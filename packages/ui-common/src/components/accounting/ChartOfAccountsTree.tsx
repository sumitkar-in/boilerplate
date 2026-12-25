import React, { useMemo } from 'react';
import { ArrowUpRight, BookOpen, Copy, Edit2, FolderTree, Plus } from 'lucide-react';
import { Button } from '../Button';
import { EmptyState } from '../LoadingEmptyStates';
import { MoneyDisplay } from '../Money';
import { StatusPill, type StatusTone } from '../StatusIndicators';
import { TreeGrid, type TreeGridColumn, type TreeGridNode } from '../TreeGrid';
import type { AccountNature } from './ChartOfAccountsToolbar';

export interface ChartAccountRow {
  id: string;
  kind: 'group' | 'ledger';
  name: string;
  code?: string | null;
  nature: AccountNature;
  isSystem?: boolean;
  /** Debit positive. */
  balanceMinor?: string;
  openingMinor?: string;
  inactive?: boolean;
}

export interface ChartOfAccountsTreeProps {
  nodes: Array<TreeGridNode<ChartAccountRow>>;
  search?: string;
  natureFilter?: AccountNature | '';
  currency?: string;
  defaultExpanded?: boolean;
  canConfigure?: boolean;
  onSelectAccount?: (row: ChartAccountRow) => void;
  onAddChild?: (parent: ChartAccountRow) => void;
  onEditAccount?: (row: ChartAccountRow) => void;
  onViewTransactions?: (row: ChartAccountRow) => void;
  onDuplicate?: (row: ChartAccountRow) => void;
  /** Extra buttons for a ledger row. */
  ledgerActions?: (row: ChartAccountRow) => React.ReactNode;
  labels?: {
    name?: string;
    code?: string;
    nature?: string;
    balance?: string;
    opening?: string;
    debit?: string;
    credit?: string;
    inactive?: string;
    duplicate?: string;
    system?: string;
    viewTransactions?: string;
    emptyTitle?: string;
    natures?: Record<AccountNature, string>;
  };
}

const NATURE_TONES: Record<AccountNature, StatusTone> = {
  asset: 'info',
  liability: 'warning',
  equity: 'neutral',
  income: 'success',
  expense: 'danger',
};

function filterTree(
  items: Array<TreeGridNode<ChartAccountRow>>,
  query: string,
  nature: AccountNature | '',
): Array<TreeGridNode<ChartAccountRow>> {
  const q = query.trim().toLowerCase();
  if (!q && !nature) return items;

  return items.flatMap((node) => {
    const filteredChildren = node.children ? filterTree(node.children, query, nature) : [];
    const matchesQuery =
      !q ||
      node.data.name.toLowerCase().includes(q) ||
      (node.data.code ?? '').toLowerCase().includes(q);
    const matchesNature = !nature || node.data.nature === nature;

    if ((matchesQuery && matchesNature) || filteredChildren.length > 0) {
      return [{ ...node, children: filteredChildren }];
    }
    return [];
  });
}

export const ChartOfAccountsTree: React.FC<ChartOfAccountsTreeProps> = ({
  nodes,
  search = '',
  natureFilter = '',
  currency,
  defaultExpanded = true,
  canConfigure = false,
  onSelectAccount,
  onAddChild,
  onEditAccount,
  onViewTransactions,
  onDuplicate,
  ledgerActions,
  labels = {},
}) => {
  const filteredNodes = useMemo(
    () => filterTree(nodes, search, natureFilter),
    [nodes, search, natureFilter],
  );

  const hasBalances = useMemo(
    () => nodes.some((n) => n.data.balanceMinor !== undefined || n.children?.some((c) => c.data.balanceMinor !== undefined)),
    [nodes],
  );

  if (filteredNodes.length === 0) {
    return (
      <EmptyState
        icon={<BookOpen size={24} aria-hidden="true" />}
        title={labels.emptyTitle ?? 'No matching accounts'}
      />
    );
  }

  const columns: Array<TreeGridColumn<ChartAccountRow>> = [
    {
      key: 'name',
      header: labels.name ?? 'Account',
      render: (r) => (
        <span className="inline-flex items-center gap-2">
          {r.kind === 'group' ? (
            <FolderTree size={14} className="text-[var(--text-muted)] shrink-0" aria-hidden="true" />
          ) : (
            <BookOpen size={14} className="text-[var(--accent)] shrink-0" aria-hidden="true" />
          )}
          {r.kind === 'ledger' && onViewTransactions ? (
            <button
              type="button"
              className="text-start text-[var(--text)] hover:text-[var(--accent)] hover:underline cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                onViewTransactions(r);
              }}
            >
              {r.name}
            </button>
          ) : (
            <span className={r.kind === 'group' ? 'font-semibold text-[var(--text-h)]' : 'text-[var(--text)]'}>
              {r.name}
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'code',
      header: labels.code ?? 'Code',
      render: (r) => (
        <span className="font-mono text-xs text-[var(--text-muted)]">{r.code ?? '—'}</span>
      ),
    },
    {
      key: 'nature',
      header: labels.nature ?? 'Nature',
      render: (r) => (
        <StatusPill
          label={labels.natures?.[r.nature] ?? r.nature.charAt(0).toUpperCase() + r.nature.slice(1)}
          tone={NATURE_TONES[r.nature]}
          dot={false}
        />
      ),
    },
    ...(hasBalances
      ? (['openingMinor', 'balanceMinor'] as const).map((field) => ({
          key: field,
          header: field === 'openingMinor' ? (labels.opening ?? 'Opening') : (labels.balance ?? 'Balance'),
          align: 'right' as const,
          render: (r: ChartAccountRow) => {
            const value = r[field];
            if (value === undefined) return '—';
            const credit = value.startsWith('-');
            return (
              <span className="inline-flex items-center justify-end gap-1">
                <MoneyDisplay minorUnits={credit ? value.slice(1) : value} currency={currency} />
                <span className="text-xs text-[var(--text-muted)]">
                  {credit ? (labels.credit ?? 'Cr') : (labels.debit ?? 'Dr')}
                </span>
              </span>
            );
          },
        }))
      : []),
    {
      key: 'meta',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center justify-end gap-1">
          {r.inactive && <StatusPill label={labels.inactive ?? 'Inactive'} tone="warning" dot={false} />}
          {r.isSystem && (
            <StatusPill label={labels.system ?? 'System'} tone="neutral" dot={false} />
          )}
          {r.kind === 'ledger' && onViewTransactions && (
            <Button
              variant="ghost"
              size="sm"
              icon={<ArrowUpRight size={13} aria-hidden="true" />}
              aria-label={`${labels.viewTransactions ?? 'Transactions'} — ${r.name}`}
              title={labels.viewTransactions ?? 'View transactions'}
              onClick={(e) => {
                e.stopPropagation();
                onViewTransactions(r);
              }}
            >
              {labels.viewTransactions ?? 'Transactions'}
            </Button>
          )}
          {canConfigure && r.kind === 'group' && onAddChild && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Add child under ${r.name}`}
              title={`Add child under ${r.name}`}
              onClick={(e) => {
                e.stopPropagation();
                onAddChild(r);
              }}
            >
              <Plus size={13} aria-hidden="true" />
            </Button>
          )}
          {r.kind === 'ledger' && ledgerActions?.(r)}
          {canConfigure && r.kind === 'ledger' && onDuplicate && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`${labels.duplicate ?? 'Duplicate'} — ${r.name}`}
              title={labels.duplicate ?? 'Duplicate'}
              onClick={(e) => {
                e.stopPropagation();
                onDuplicate(r);
              }}
            >
              <Copy size={13} aria-hidden="true" />
            </Button>
          )}
          {canConfigure && !r.isSystem && onEditAccount && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Edit ${r.name}`}
              title={`Edit ${r.name}`}
              onClick={(e) => {
                e.stopPropagation();
                onEditAccount(r);
              }}
            >
              <Edit2 size={13} aria-hidden="true" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <TreeGrid<ChartAccountRow>
      nodes={filteredNodes}
      columns={columns}
      defaultExpanded={defaultExpanded}
      onRowClick={onSelectAccount ? (node) => onSelectAccount(node.data) : undefined}
    />
  );
};
