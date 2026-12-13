import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  AccountingDocumentForm,
  BaseCurrencySelectorCard,
  DocumentItemsTable,
  NarrationField,
  PeriodLockFormCard,
  PurchaseEntryPanel,
  type DocumentLineItem,
  type PurchaseEntryValue,
} from '../index';

const meta: Meta = { title: 'Modules/Accounting/Extracted' };
export default meta;
type Story = StoryObj;

export const BaseCurrencySelector: Story = {
  render: () => (
    <div className="max-w-lg p-4">
      <BaseCurrencySelectorCard
        current="INR"
        canConfigure
        currencyOptions={[
          { label: 'INR', value: 'INR' },
          { label: 'USD', value: 'USD' },
          { label: 'EUR', value: 'EUR' },
        ]}
        onSave={async () => undefined}
      />
    </div>
  ),
};

export const PeriodLockForm: Story = {
  render: () => (
    <div className="max-w-lg p-4">
      <PeriodLockFormCard
        lockedThrough="2026-03-31"
        canConfigure
        onApply={async () => true}
      />
    </div>
  ),
};

const DocumentItemsDemo: React.FC = () => {
  const [items, setItems] = useState<DocumentLineItem[]>([
    { key: 1, ledgerId: 'l-1', amountMinor: '150000', narration: 'Consulting retainer' },
  ]);
  return (
    <div className="max-w-3xl p-4">
      <DocumentItemsTable
        items={items}
        onChange={setItems}
        onAddItem={() =>
          setItems((prev) => [
            ...prev,
            { key: Date.now(), ledgerId: '', amountMinor: '0', narration: '' },
          ])
        }
        ledgerOptions={[
          { value: 'l-1', label: '4001 Consulting Revenue' },
          { value: 'l-2', label: '5002 Cloud Hosting' },
        ]}
        currency="INR"
      />
    </div>
  );
};

export const DocumentItems: Story = {
  render: () => <DocumentItemsDemo />,
};

const AccountingDocumentFormDemo: React.FC = () => {
  const [date, setDate] = useState('2026-12-12');
  const [dueDate, setDueDate] = useState('2026-12-31');
  const [partyId, setPartyId] = useState('p-1');
  const [narration, setNarration] = useState('Monthly retainer');
  const [items, setItems] = useState<DocumentLineItem[]>([
    { key: 1, ledgerId: 'l-1', amountMinor: '250000', narration: 'Advisory' },
  ]);
  return (
    <div className="max-w-3xl p-4">
      <AccountingDocumentForm
        kind="sales"
        currency="INR"
        date={date}
        dueDate={dueDate}
        paidMode="credit"
        onCredit={false}
        needsParty
        partyId={partyId}
        partyLabel="Customer"
        billNo=""
        paidFromLedgerId=""
        narration={narration}
        items={items}
        totalMinor="250000"
        partyOptions={[{ value: 'p-1', label: 'C001 Acme Corp' }]}
        paidFromOptions={[]}
        itemLedgerOptions={[{ value: 'l-1', label: '4001 Consulting Revenue' }]}
        onDateChange={setDate}
        onDueDateChange={setDueDate}
        onPaidModeChange={() => undefined}
        onPartyChange={setPartyId}
        onBillNoChange={() => undefined}
        onPaidFromChange={() => undefined}
        onItemsChange={setItems}
        onAddItem={() =>
          setItems((prev) => [...prev, { key: Date.now(), ledgerId: '', amountMinor: '0', narration: '' }])
        }
        onNarrationChange={setNarration}
        onSubmit={() => undefined}
      />
    </div>
  );
};

export const DocumentForm: Story = {
  render: () => <AccountingDocumentFormDemo />,
};

const PurchaseEntryDemo: React.FC = () => {
  const [value, setValue] = useState<PurchaseEntryValue>({
    vendorId: 'v-1',
    billNo: 'BILL-2026-014',
    billDate: '2026-12-12',
    dueDate: '2026-12-27',
    paidMode: 'credit',
    paidFromLedgerId: 'l-bank',
    narration: 'December cloud infrastructure bill',
    items: [
      { key: 1, ledgerId: 'l-cloud', amountMinor: '485000', narration: 'Compute & DB' },
    ],
  });

  const totalMinor = value.items
    .reduce((acc, it) => acc + BigInt(it.amountMinor || '0'), 0n)
    .toString();

  return (
    <div className="max-w-3xl p-4">
      <PurchaseEntryPanel
        value={value}
        currency="INR"
        vendorOptions={[{ value: 'v-1', label: 'V001 CloudHost Pvt Ltd' }]}
        paidFromOptions={[{ value: 'l-bank', label: '1120 HDFC Current Account' }]}
        ledgerOptions={[
          { value: 'l-cloud', label: '5002 Cloud Hosting' },
          { value: 'l-office', label: '5010 Office Supplies' },
        ]}
        totalMinor={totalMinor}
        onChange={setValue}
        onAddItem={() =>
          setValue((prev) => ({
            ...prev,
            items: [...prev.items, { key: Date.now(), ledgerId: '', amountMinor: '0', narration: '' }],
          }))
        }
        onReset={() =>
          setValue({
            vendorId: '',
            billNo: '',
            billDate: '2026-12-12',
            dueDate: '',
            paidMode: 'credit',
            paidFromLedgerId: '',
            narration: '',
            items: [{ key: Date.now(), ledgerId: '', amountMinor: '0', narration: '' }],
          })
        }
        onSubmit={() => undefined}
      />
    </div>
  );
};

export const PurchaseEntry: Story = {
  render: () => <PurchaseEntryDemo />,
};

const NarrationPickerDemo: React.FC = () => {
  const [narration, setNarration] = useState('');
  return (
    <div className="max-w-2xl p-4 bg-[var(--surface)] border border-[var(--border)] rounded-lg">
      <NarrationField kind="payment" value={narration} onChange={setNarration} />
    </div>
  );
};

export const NarrationPicker: Story = {
  render: () => <NarrationPickerDemo />,
};
