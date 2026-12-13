import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  Button,
  ExpenseEntryDrawer,
  IndirectIncomeDrawer,
  SalesOrderBuilder,
  type ExpenseEntryValue,
  type IndirectIncomeValue,
  type SalesOrderValue,
} from '../index';

const meta: Meta = { title: 'Modules/Accounting/Transactions & Orders' };
export default meta;
type Story = StoryObj;

const CURRENCY_OPTIONS = [
  { value: 'USD', label: 'USD — US Dollar' },
  { value: 'INR', label: 'INR — Indian Rupee' },
  { value: 'EUR', label: 'EUR — Euro' },
];

const CATEGORY_OPTIONS = [
  { value: 'interest', label: 'Bank Interest' },
  { value: 'fx-gain', label: 'Foreign Exchange Gain' },
  { value: 'consulting', label: 'Other Consulting Income' },
];

const VENDOR_OPTIONS = [
  { value: 'v-1', label: 'CloudHost India Pvt Ltd (27AABCU9603R1ZM)' },
  { value: 'v-2', label: 'Zenith Office Supplies' },
];

const CUSTOMER_OPTIONS = [
  { value: 'c-1', label: 'Acme Solutions Pvt Ltd' },
  { value: 'c-2', label: 'Horizon Tech Services' },
];

const IndirectIncomeDemo: React.FC = () => {
  const [open, setOpen] = useState(true);
  const [value, setValue] = useState<IndirectIncomeValue>({
    amountMinor: '25000',
    date: '2026-12-12',
    multiCurrency: true,
    currency: 'USD',
    conversionRate: '92.36985',
    categoryId: 'interest',
    notes: '',
    attachment: null,
  });

  return (
    <div className="p-4">
      <Button variant="primary" onClick={() => setOpen(true)}>
        Open Indirect Income
      </Button>
      <IndirectIncomeDrawer
        isOpen={open}
        value={value}
        currencyOptions={CURRENCY_OPTIONS}
        categoryOptions={CATEGORY_OPTIONS}
        onChange={setValue}
        onClose={() => setOpen(false)}
        onSubmit={() => setOpen(false)}
      />
    </div>
  );
};

const ExpenseEntryDemo: React.FC = () => {
  const [open, setOpen] = useState(true);
  const [value, setValue] = useState<ExpenseEntryValue>({
    withVendor: true,
    multiCurrency: false,
    vendorId: 'v-1',
    expenseDate: '2026-12-12',
    supplierInvoiceDate: '2026-12-10',
    supplierInvoiceNo: 'INV-2026-88',
    amountType: 'total',
    amountMinor: '420000',
    currency: 'INR',
    conversionRate: '1',
    notes: '',
    attachment: null,
  });

  return (
    <div className="p-4">
      <Button variant="primary" onClick={() => setOpen(true)}>
        Open Expense Entry
      </Button>
      <ExpenseEntryDrawer
        isOpen={open}
        value={value}
        vendorOptions={VENDOR_OPTIONS}
        currencyOptions={CURRENCY_OPTIONS}
        onChange={setValue}
        onAddVendor={() => undefined}
        onUploadWithAi={() => undefined}
        onClose={() => setOpen(false)}
        onSubmit={() => setOpen(false)}
      />
    </div>
  );
};

const SalesOrderDemo: React.FC = () => {
  const [value, setValue] = useState<SalesOrderValue>({
    seriesPrefix: 'SO',
    orderNumber: '1',
    docType: 'regular',
    dispatchFrom: 'kolkata',
    customerId: 'c-1',
    orderDate: '2026-12-12',
    validityDate: '2026-12-26',
    reference: '',
    poNumber: '',
    productSearch: '',
    quickQty: '1',
    globalDiscountPct: '0',
    items: [
      {
        id: 'line-1',
        description: 'Cloud Hosting (Annual)',
        hsnSac: '99831',
        quantity: '1',
        unitPriceMinor: '2500000',
        taxRateBps: 1800,
      },
    ],
  });

  return (
    <div className="p-4">
      <SalesOrderBuilder
        subtitle="ABC Corp — 27AABCU9603R1ZM"
        value={value}
        docTypeOptions={[
          { value: 'regular', label: 'Regular' },
          { value: 'export', label: 'Export' },
        ]}
        dispatchOptions={[
          { value: 'kolkata', label: 'P-30, Tollygunge, Kolkata' },
          { value: 'bengaluru', label: 'Indiranagar Hub, Bengaluru' },
        ]}
        customerOptions={CUSTOMER_OPTIONS}
        onChange={setValue}
        onBack={() => undefined}
        onCreateCustomer={() => undefined}
        onNewProduct={() => undefined}
        onAddToBill={() => {
          const desc = value.productSearch.trim() || 'Consulting Retainer';
          setValue((prev) => ({
            ...prev,
            productSearch: '',
            items: [
              ...prev.items,
              {
                id: `line-${Date.now()}`,
                description: desc,
                hsnSac: '99831',
                quantity: prev.quickQty || '1',
                unitPriceMinor: '500000',
                taxRateBps: 1800,
              },
            ],
          }));
        }}
        onSaveDraft={() => undefined}
        onSaveAndPrint={() => undefined}
        onSave={() => undefined}
      />
    </div>
  );
};

export const IndirectIncome: Story = {
  render: () => <IndirectIncomeDemo />,
};

export const ExpenseEntry: Story = {
  render: () => <ExpenseEntryDemo />,
};

export const SalesOrder: Story = {
  render: () => <SalesOrderDemo />,
};
