import React, { useState } from 'react';
import { Button } from '../Button';
import { Checkbox, Input, SearchableSelect, Select } from '../FormControls';
import { Modal } from '../Modal';
import { MoneyInput } from '../Money';
import type { AccountNature } from './ChartOfAccountsToolbar';

export interface AccountFormValue {
  id?: string;
  kind: 'group' | 'ledger';
  code: string;
  name: string;
  parentId: string;
  nature: AccountNature;
  openingBalanceMinor?: string;
  isActive?: boolean;
}

export interface AccountGroupOption {
  value: string;
  label: string;
  nature: AccountNature;
}

export interface AccountFormModalProps {
  isOpen: boolean;
  initial: AccountFormValue | null;
  defaultKind?: 'group' | 'ledger';
  parentOptions: AccountGroupOption[];
  currency?: string;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (value: AccountFormValue) => Promise<void> | void;
}

const NATURES: Array<{ value: AccountNature; label: string }> = [
  { value: 'asset', label: 'Asset' },
  { value: 'liability', label: 'Liability' },
  { value: 'equity', label: 'Equity' },
  { value: 'income', label: 'Income' },
  { value: 'expense', label: 'Expense' },
];

const emptyAccount = (kind: 'group' | 'ledger'): AccountFormValue => ({
  kind,
  code: '',
  name: '',
  parentId: '',
  nature: 'asset',
  openingBalanceMinor: '0',
  isActive: true,
});

export const AccountFormModal: React.FC<AccountFormModalProps> = ({
  isOpen,
  initial,
  defaultKind = 'ledger',
  parentOptions,
  currency = 'INR',
  isSubmitting = false,
  onClose,
  onSubmit,
}) => {
  const [form, setForm] = useState<AccountFormValue>(() => initial ?? emptyAccount(defaultKind));
  const seedKey = isOpen ? `${initial?.id ?? 'new'}-${defaultKind}-${initial?.parentId ?? ''}` : null;
  const [lastSeed, setLastSeed] = useState<string | null>(seedKey);

  if (seedKey !== lastSeed) {
    setLastSeed(seedKey);
    if (seedKey !== null) setForm(initial ?? emptyAccount(defaultKind));
  }

  const editing = Boolean(initial?.id);
  const selectedParent = parentOptions.find((p) => p.value === form.parentId);

  const handleParentChange = (parentId: string) => {
    const parent = parentOptions.find((p) => p.value === parentId);
    setForm((cur) => ({
      ...cur,
      parentId,
      nature: parent ? parent.nature : cur.nature,
    }));
  };

  const title = editing
    ? `Edit ${form.kind === 'group' ? 'account group' : 'ledger'}`
    : `New ${form.kind === 'group' ? 'account group' : 'ledger'}`;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={isSubmitting || !form.name.trim() || (!editing && !form.code.trim())}
            onClick={() => void onSubmit({ ...form, code: form.code.trim(), name: form.name.trim() })}
          >
            {isSubmitting ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {!editing && (
          <Select
            label="Account type"
            value={form.kind}
            options={[
              { value: 'ledger', label: 'Ledger' },
              { value: 'group', label: 'Account group' },
            ]}
            onChange={(e) => setForm((c) => ({ ...c, kind: e.target.value as 'group' | 'ledger' }))}
          />
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Code"
            value={form.code}
            disabled={editing}
            maxLength={32}
            placeholder="1100"
            onChange={(e) => setForm((c) => ({ ...c, code: e.target.value }))}
          />
          <Input
            label="Name"
            value={form.name}
            maxLength={255}
            placeholder="Cash in Hand"
            onChange={(e) => setForm((c) => ({ ...c, name: e.target.value }))}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <SearchableSelect
            label="Parent group"
            value={form.parentId}
            options={[{ value: '', label: 'Top-level (none)' }, ...parentOptions]}
            onValueChange={handleParentChange}
          />
          <Select
            label="Nature"
            value={form.nature}
            disabled={Boolean(selectedParent) || editing}
            options={NATURES}
            onChange={(e) => setForm((c) => ({ ...c, nature: e.target.value as AccountNature }))}
          />
        </div>
        {form.kind === 'ledger' && !editing && (
          <MoneyInput
            label="Opening balance"
            currency={currency}
            value={form.openingBalanceMinor ?? '0'}
            onChange={(openingBalanceMinor) => setForm((c) => ({ ...c, openingBalanceMinor }))}
          />
        )}
        {editing && (
          <Checkbox
            label="Active"
            checked={form.isActive ?? true}
            onChange={(e) => setForm((c) => ({ ...c, isActive: e.target.checked }))}
          />
        )}
      </div>
    </Modal>
  );
};
