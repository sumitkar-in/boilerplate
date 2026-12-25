import React from 'react';
import { Button } from './Button';

export interface BulkActionBarProps {
  /** For example "3 selected". */
  summary: string;
  clearLabel: string;
  actions: Array<{ id: string; label: string; danger?: boolean; onRun: () => void }>;
  busy?: boolean;
  onClear: () => void;
}

/** Actions on the ticked rows of a table. */
export const BulkActionBar: React.FC<BulkActionBarProps> = ({ summary, clearLabel, actions, busy, onClear }) => (
  <div className="flex flex-wrap items-center gap-2 px-4 py-2 text-sm" role="toolbar" aria-label={summary}>
    <span className="text-[var(--text-muted)]">{summary}</span>
    {actions.map((a) => (
      <Button key={a.id} size="sm" variant={a.danger ? 'danger' : 'outline'} disabled={busy} onClick={a.onRun}>
        {a.label}
      </Button>
    ))}
    <Button size="sm" variant="ghost" disabled={busy} onClick={onClear}>
      {clearLabel}
    </Button>
  </div>
);
