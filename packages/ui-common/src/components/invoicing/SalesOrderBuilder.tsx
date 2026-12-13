import React from 'react';
import { ArrowRight, Printer, Save } from 'lucide-react';
import { Button } from '../Button';
import { DateInput } from '../DateControls';
import { Input, SearchableSelect } from '../FormControls';
import { DocumentCreatorHeader } from './DocumentCreatorHeader';
import { InvoiceLineItemsEditor, type InvoiceLineItem } from './InvoiceLineItemsEditor';
import { ProductQuickAddBar } from './ProductQuickAddBar';

export interface SalesOrderValue {
  seriesPrefix: string;
  orderNumber: string;
  docType: string;
  dispatchFrom: string;
  customerId: string;
  orderDate: string;
  validityDate: string;
  reference: string;
  poNumber: string;
  productSearch: string;
  quickQty: string;
  globalDiscountPct: string;
  items: InvoiceLineItem[];
}

export interface SalesOrderBuilderProps {
  title?: string;
  subtitle?: string;
  currency?: string;
  value: SalesOrderValue;
  docTypeOptions: Array<{ value: string; label: string }>;
  dispatchOptions: Array<{ value: string; label: string }>;
  customerOptions: Array<{ value: string; label: string }>;
  saving?: boolean;
  onChange: (next: SalesOrderValue) => void;
  onBack?: () => void;
  onCreateCustomer?: () => void;
  onNewProduct?: () => void;
  onAddToBill: () => void;
  onOpenSettings?: () => void;
  onSaveDraft?: () => void;
  onSaveAndPrint?: () => void;
  onSave: () => void;
}

export const SalesOrderBuilder: React.FC<SalesOrderBuilderProps> = ({
  title = 'Create Sales Order',
  subtitle,
  currency = 'INR',
  value,
  docTypeOptions,
  dispatchOptions,
  customerOptions,
  saving = false,
  onChange,
  onBack,
  onCreateCustomer,
  onNewProduct,
  onAddToBill,
  onOpenSettings,
  onSaveDraft,
  onSaveAndPrint,
  onSave,
}) => {
  const totalQty = value.items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);

  return (
    <div className="flex flex-col gap-4 [&_.ui-field]:mb-0">
      <DocumentCreatorHeader
        title={title}
        subtitle={subtitle}
        seriesPrefix={value.seriesPrefix}
        documentNumber={value.orderNumber}
        docType={value.docType}
        docTypeOptions={docTypeOptions}
        dispatchFrom={value.dispatchFrom}
        dispatchOptions={dispatchOptions}
        bankAccount=""
        bankOptions={[]}
        issueDate={value.orderDate}
        dueDate={value.validityDate}
        saving={saving}
        onBack={onBack}
        onSeriesChange={(seriesPrefix) => onChange({ ...value, seriesPrefix })}
        onNumberChange={(orderNumber) => onChange({ ...value, orderNumber })}
        onDocTypeChange={(docType) => onChange({ ...value, docType })}
        onDispatchChange={(dispatchFrom) => onChange({ ...value, dispatchFrom })}
        onBankChange={() => undefined}
        onIssueDateChange={(orderDate) => onChange({ ...value, orderDate })}
        onDueDateChange={(validityDate) => onChange({ ...value, validityDate })}
        onOpenSettings={onOpenSettings}
        onSave={onSave}
      />

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(260px,1fr)_minmax(0,2fr)] gap-4">
        <div className="flex flex-col gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-h)]">Select Customer</span>
            {onCreateCustomer && (
              <button
                type="button"
                onClick={onCreateCustomer}
                className="text-xs font-medium text-[var(--accent)] hover:underline"
              >
                + Create Customer
              </button>
            )}
          </div>
          <SearchableSelect
            value={value.customerId}
            placeholder="Search customers by name, company, GSTIN..."
            options={customerOptions}
            onValueChange={(customerId) => onChange({ ...value, customerId })}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
          <DateInput
            label="Sales Order Date"
            value={value.orderDate}
            onChange={(orderDate) => onChange({ ...value, orderDate })}
          />
          <DateInput
            label="Validity"
            value={value.validityDate}
            onChange={(validityDate) => onChange({ ...value, validityDate })}
          />
          <Input
            label="Reference"
            placeholder="PO, Sales Person, Shipment..."
            value={value.reference}
            onChange={(e) => onChange({ ...value, reference: e.target.value })}
          />
          <Input
            label="PO Number"
            placeholder="(Optional)"
            value={value.poNumber}
            onChange={(e) => onChange({ ...value, poNumber: e.target.value })}
          />
        </div>
      </div>

      <ProductQuickAddBar
        search={value.productSearch}
        quantity={value.quickQty}
        globalDiscountPct={value.globalDiscountPct}
        itemCount={value.items.length}
        totalQty={String(totalQty)}
        onSearchChange={(productSearch) => onChange({ ...value, productSearch })}
        onQuantityChange={(quickQty) => onChange({ ...value, quickQty })}
        onGlobalDiscountChange={(globalDiscountPct) => onChange({ ...value, globalDiscountPct })}
        onNewProduct={onNewProduct}
        onAddToBill={onAddToBill}
      >
        <InvoiceLineItemsEditor
          items={value.items}
          currency={currency}
          onChange={(items) => onChange({ ...value, items })}
        />
      </ProductQuickAddBar>

      <div className="flex flex-wrap items-center justify-end gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
        {onSaveDraft && (
          <Button type="button" variant="secondary" size="sm" onClick={onSaveDraft}>
            <Save size={14} aria-hidden="true" />
            Save as Draft
          </Button>
        )}
        {onSaveAndPrint && (
          <Button type="button" variant="outline" size="sm" onClick={onSaveAndPrint}>
            <Printer size={14} aria-hidden="true" />
            Save and Print
          </Button>
        )}
        <Button type="button" variant="primary" size="sm" disabled={saving} onClick={onSave}>
          {saving ? 'Saving...' : 'Save'}
          <ArrowRight size={14} aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
};
