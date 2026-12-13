import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  Button,
  DocumentCreatorHeader,
  DocumentCustomFieldsDrawer,
  DocumentMoreAccordion,
  DocumentSettingsDrawer,
  DocumentSummaryStrip,
  InvoiceTotalsSummary,
  PrintableBillView,
  ProductQuickAddBar,
  type DocumentCustomFieldRow,
  type DocumentSettingToggle,
} from '../index';

const meta: Meta = { title: 'Modules/Invoicing/Workspace' };
export default meta;
type Story = StoryObj;

export const SummaryStrip: Story = {
  render: () => (
    <div className="p-4">
      <DocumentSummaryStrip
        currency="INR"
        items={[
          { key: 'total', label: 'Total', minorUnits: '125000', tone: 'neutral' },
          { key: 'paid', label: 'Paid', minorUnits: '75000', tone: 'success' },
          { key: 'pending', label: 'Pending', minorUnits: '50000', tone: 'warning' },
        ]}
      />
    </div>
  ),
};

const CreatorHeaderDemo: React.FC = () => {
  const [seriesPrefix, setSeriesPrefix] = useState('2025-');
  const [documentNumber, setDocumentNumber] = useState('115');
  const [docType, setDocType] = useState('regular');
  const [dispatchFrom, setDispatchFrom] = useState('kolkata');
  const [bankAccount, setBankAccount] = useState('hdfc');
  const [issueDate, setIssueDate] = useState('2026-12-12');
  const [dueDate, setDueDate] = useState('2026-12-27');
  return (
    <div className="p-4">
      <DocumentCreatorHeader
        title="Create Invoice"
        subtitle="ABC Corp Pvt Ltd"
        seriesPrefix={seriesPrefix}
        documentNumber={documentNumber}
        docType={docType}
        docTypeOptions={[{ value: 'regular', label: 'Regular' }, { value: 'export', label: 'Export' }]}
        dispatchFrom={dispatchFrom}
        dispatchOptions={[{ value: 'kolkata', label: 'P-30 Prince Anwar Shah Rd, Kolkata' }]}
        bankAccount={bankAccount}
        bankOptions={[{ value: 'hdfc', label: 'HDFC Bank (XX6970)' }]}
        issueDate={issueDate}
        dueDate={dueDate}
        onBack={() => undefined}
        onSeriesChange={setSeriesPrefix}
        onNumberChange={setDocumentNumber}
        onDocTypeChange={setDocType}
        onDispatchChange={setDispatchFrom}
        onBankChange={setBankAccount}
        onIssueDateChange={setIssueDate}
        onDueDateChange={setDueDate}
        onOpenSettings={() => undefined}
        onSave={() => undefined}
      />
    </div>
  );
};

export const CreatorHeader: Story = {
  render: () => <CreatorHeaderDemo />,
};

const ProductQuickAddDemo: React.FC = () => {
  const [search, setSearch] = useState('');
  const [qty, setQty] = useState('1');
  const [discount, setDiscount] = useState('0');
  return (
    <div className="p-4">
      <ProductQuickAddBar
        search={search}
        quantity={qty}
        globalDiscountPct={discount}
        itemCount={0}
        totalQty="0.000"
        onSearchChange={setSearch}
        onQuantityChange={setQty}
        onAddToBill={() => undefined}
        onNewProduct={() => undefined}
        onGlobalDiscountChange={setDiscount}
        onAdditionalCharges={() => undefined}
      />
    </div>
  );
};

export const ProductQuickAdd: Story = {
  render: () => <ProductQuickAddDemo />,
};

const TotalsAndPaymentDemo: React.FC = () => {
  const [rcm, setRcm] = useState(false);
  const [roundOff, setRoundOff] = useState(true);
  const [discType, setDiscType] = useState<'pct' | 'flat'>('pct');
  const [discVal, setDiscVal] = useState('0');
  const [sig, setSig] = useState('none');
  const [paid, setPaid] = useState(false);
  const [note, setNote] = useState('');
  const [amt, setAmt] = useState('0');
  const [mode, setMode] = useState('upi');
  const [bank, setBank] = useState('hdfc');
  return (
    <div className="max-w-lg p-4">
      <InvoiceTotalsSummary
        currency="INR"
        taxableMinor="100000"
        taxMinor="18000"
        roundOffMinor="0"
        totalMinor="118000"
        roundOff={roundOff}
        extraDiscountType={discType}
        extraDiscountValue={discVal}
        signatureId={sig}
        signatureOptions={[{ value: 'none', label: 'No Signature' }, { value: 'auth', label: 'Authorized Signatory' }]}
        markFullyPaid={paid}
        paymentNote={note}
        paymentAmount={amt}
        paymentMode={mode}
        paymentModeOptions={[{ value: 'upi', label: 'UPI' }, { value: 'neft', label: 'NEFT' }]}
        bankId={bank}
        bankOptions={[{ value: 'hdfc', label: 'HDFC Bank (50200105396970)' }]}
        rcmEnabled={rcm}
        onToggleRcm={() => setRcm((v) => !v)}
        onAddTds={() => undefined}
        onAddTcs={() => undefined}
        onExtraDiscountTypeChange={setDiscType}
        onExtraDiscountValueChange={setDiscVal}
        onRoundOffChange={setRoundOff}
        onSignatureChange={setSig}
        onMarkFullyPaidChange={setPaid}
        onPaymentNoteChange={setNote}
        onPaymentAmountChange={setAmt}
        onPaymentModeChange={setMode}
        onBankChange={setBank}
      />
    </div>
  );
};

export const TotalsAndPayment: Story = {
  render: () => <TotalsAndPaymentDemo />,
};

const MoreAccordionDemo: React.FC = () => {
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('');
  return (
    <div className="max-w-lg p-4">
      <DocumentMoreAccordion
        notes={notes}
        terms={terms}
        onNotesChange={setNotes}
        onTermsChange={setTerms}
        onAttachClick={() => undefined}
        onEWayBillClick={() => undefined}
        onEInvoiceClick={() => undefined}
      />
    </div>
  );
};

export const MoreAccordion: Story = {
  render: () => <MoreAccordionDemo />,
};

const CustomFieldsDrawerDemo: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState<DocumentCustomFieldRow[]>([
    { id: '1', scope: 'items', name: 'Item (Product Name)', showInPdf: true, showInTotals: false, active: true, editable: false },
    { id: '2', scope: 'items', name: 'Taxable Value (Net Amount)', showInPdf: true, showInTotals: true, active: true },
    { id: '3', scope: 'charges', name: 'Delivery / Shipping Charges (+)', isDefault: false },
  ]);
  return (
    <div className="p-4">
      <Button variant="primary" onClick={() => setOpen(true)}>Open Custom Fields Drawer</Button>
      <DocumentCustomFieldsDrawer
        isOpen={open}
        fields={fields}
        onClose={() => setOpen(false)}
        onNewField={() => undefined}
        onToggleField={(id, key, val) =>
          setFields((prev) => prev.map((f) => (f.id === id ? { ...f, [key]: val } : f)))
        }
        onEditField={() => undefined}
        onDeleteField={(id) => setFields((prev) => prev.filter((f) => f.id !== id))}
      />
    </div>
  );
};

export const CustomFieldsDrawer: Story = {
  render: () => <CustomFieldsDrawerDemo />,
};

const SettingsDrawerDemo: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [toggles, setToggles] = useState<DocumentSettingToggle[]>([
    { key: 'images', label: 'Show Images', description: 'Show product images on PDFs (up to 10)', checked: false },
    { key: 'dueDate', label: 'Show Due Date', description: 'Show due date on PDFs', checked: true },
    { key: 'dispatch', label: 'Show Dispatch Address', description: 'Show dispatch address on PDFs', checked: true },
    { key: 'roundOff', label: 'Show Round Off', description: 'Show round-off on PDFs', checked: true },
  ]);
  return (
    <div className="p-4">
      <Button variant="primary" onClick={() => setOpen(true)}>Open Document Settings Drawer</Button>
      <DocumentSettingsDrawer
        isOpen={open}
        toggles={toggles}
        onClose={() => setOpen(false)}
        onToggle={(key, checked) =>
          setToggles((prev) => prev.map((t) => (t.key === key ? { ...t, checked } : t)))
        }
        onSave={() => setOpen(false)}
      />
    </div>
  );
};

export const SettingsDrawer: Story = {
  render: () => <SettingsDrawerDemo />,
};

export const PrintableBill: Story = {
  render: () => (
    <div className="max-w-2xl p-4">
      <PrintableBillView
        billNo="SI/2026-27/00001"
        partyCode="C001"
        partyName="Acme Solutions Pvt Ltd"
        directionLabel="Receivable"
        voucherNumber="SI/2026-27/00001"
        billDate="2026-12-12"
        dueDate="2026-12-27"
        currency="INR"
        amountMinor="2500000"
        allocatedMinor="1000000"
        outstandingMinor="1500000"
        statusLabel="Open"
        statusTone="info"
      />
    </div>
  ),
};
