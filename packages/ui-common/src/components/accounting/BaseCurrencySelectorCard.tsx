import React, { useState } from 'react';
import { Button } from '../Button';
import { Card } from '../FeedbackContainers';
import { Select } from '../FormControls';
import { StatusPill } from '../StatusIndicators';

export interface BaseCurrencySelectorCardProps {
  current: string | null;
  canConfigure: boolean;
  currencyOptions: Array<{ label: string; value: string }>;
  defaultCurrency?: string;
  busy?: boolean;
  title?: string;
  currentText?: string;
  emptyText?: string;
  currencyLabel?: string;
  saveLabel?: string;
  warningText?: string;
  onSave: (currency: string) => Promise<void> | void;
}

export const BaseCurrencySelectorCard: React.FC<BaseCurrencySelectorCardProps> = ({
  current,
  canConfigure,
  currencyOptions,
  defaultCurrency = 'INR',
  busy = false,
  title = 'Base currency',
  currentText,
  emptyText = 'No base currency yet. Vouchers cannot be posted until one is set.',
  currencyLabel = 'Currency',
  saveLabel = 'Set base currency',
  warningText = 'Choose carefully: the base currency cannot be changed once the first voucher is posted.',
  onSave,
}) => {
  const [value, setValue] = useState(defaultCurrency);

  return (
    <Card
      title={title}
      actions={current ? <StatusPill label={current} tone="info" dot={false} /> : undefined}
    >
      <p className="text-xs text-[var(--text-muted)]">
        {current ? (currentText ?? `Base currency is ${current}.`) : emptyText}
      </p>
      {canConfigure && (
        <div className="flex flex-col gap-3 pt-1">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-40 [&_.ui-field]:mb-0!">
              <Select
                label={currencyLabel}
                value={value}
                options={currencyOptions}
                onChange={(e) => setValue(e.target.value)}
              />
            </div>
            <Button disabled={busy} onClick={() => void onSave(value)}>
              {saveLabel}
            </Button>
          </div>
          <p className="text-xs text-[var(--text-muted)]">{warningText}</p>
        </div>
      )}
    </Card>
  );
};
