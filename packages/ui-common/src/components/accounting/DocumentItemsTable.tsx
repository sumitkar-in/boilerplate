import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '../Button';
import { Input, SearchableSelect } from '../FormControls';
import { MoneyInput } from '../Money';

export interface DocumentLineItem {
  key: number;
  ledgerId: string;
  amountMinor: string;
  narration?: string;
}

export interface DocumentItemsTableProps {
  items: DocumentLineItem[];
  onChange: (items: DocumentLineItem[]) => void;
  onAddItem: () => void;
  ledgerOptions: Array<{ value: string; label: string }>;
  currency: string;
  ledgerLabel?: string;
  amountLabel?: string;
  narrationLabel?: string;
  selectLedgerPlaceholder?: string;
  searchPlaceholder?: string;
  removeItemAriaLabel?: string;
  addItemLabel?: string;
  /** Extra fields under a line, e.g. its cost centres. Patches keep fields this table does not know. */
  renderExtra?: (item: DocumentLineItem) => React.ReactNode;
}

export const DocumentItemsTable: React.FC<DocumentItemsTableProps> = ({
  items,
  onChange,
  onAddItem,
  ledgerOptions,
  currency,
  ledgerLabel = 'Ledger',
  amountLabel = 'Amount',
  narrationLabel = 'Description',
  selectLedgerPlaceholder = 'Select ledger',
  searchPlaceholder = 'Search…',
  removeItemAriaLabel = 'Remove item',
  addItemLabel = 'Add line',
  renderExtra,
}) => {
  const patch = (key: number, p: Partial<DocumentLineItem>) =>
    onChange(items.map((item) => (item.key === key ? { ...item, ...p } : item)));

  return (
    <div className="flex flex-col gap-3">
      {items.map((it, idx) => (
        <React.Fragment key={it.key}>
        <div
          className="grid grid-cols-1 gap-3 md:grid-cols-[2fr_1fr_2fr_auto] md:items-end"
        >
          <SearchableSelect
            label={idx === 0 ? ledgerLabel : undefined}
            value={it.ledgerId}
            options={ledgerOptions}
            placeholder={selectLedgerPlaceholder}
            searchPlaceholder={searchPlaceholder}
            onValueChange={(ledgerId) => patch(it.key, { ledgerId })}
          />
          <MoneyInput
            label={idx === 0 ? amountLabel : undefined}
            currency={currency}
            value={it.amountMinor}
            onChange={(amountMinor) => patch(it.key, { amountMinor })}
          />
          <Input
            label={idx === 0 ? narrationLabel : undefined}
            value={it.narration ?? ''}
            maxLength={255}
            onChange={(e) => patch(it.key, { narration: e.target.value })}
          />
          <Button
            size="sm"
            variant="ghost"
            aria-label={removeItemAriaLabel}
            disabled={items.length === 1}
            onClick={() => onChange(items.filter((item) => item.key !== it.key))}
          >
            <Trash2 size={16} aria-hidden="true" />
          </Button>
        </div>
        {renderExtra?.(it)}
        </React.Fragment>
      ))}
      <div>
        <Button size="sm" variant="outline" onClick={onAddItem}>
          <Plus size={16} aria-hidden="true" /> {addItemLabel}
        </Button>
      </div>
    </div>
  );
};
