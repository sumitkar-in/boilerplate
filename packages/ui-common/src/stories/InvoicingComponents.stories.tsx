import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  InvoiceLineItemsEditor,
  InvoicePreview,
  InvoiceStatusBadge,
  InvoiceTotalsCard,
  PaymentReceiptCard,
  type InvoiceLineItem,
} from '../index';

const meta: Meta = { title: 'Modules/Invoicing' };
export default meta;
type Story = StoryObj;

const InvoiceLineItemsEditorDemo: React.FC = () => {
  const [items, setItems] = React.useState<InvoiceLineItem[]>([
    { id: '1', description: 'Cloud Hosting (Dec)', hsnSac: '998315', quantity: '1', unitPriceMinor: '250000', taxRateBps: 1800 },
    { id: '2', description: 'Support Retainer', hsnSac: '998314', quantity: '2', unitPriceMinor: '100000', taxRateBps: 1800 },
  ]);
  return <InvoiceLineItemsEditor items={items} onChange={setItems} />;
};

export const InvoiceStatusBadgeStory: Story = {
  name: 'InvoiceStatusBadge',
  render: () => (
    <div className="flex flex-wrap gap-2">
      <InvoiceStatusBadge status="draft" />
      <InvoiceStatusBadge status="issued" />
      <InvoiceStatusBadge status="sent" />
      <InvoiceStatusBadge status="partially_paid" />
      <InvoiceStatusBadge status="paid" />
      <InvoiceStatusBadge status="overdue" />
      <InvoiceStatusBadge status="void" />
    </div>
  ),
};

export const InvoiceLineItemsEditorStory: Story = {
  name: 'InvoiceLineItemsEditor',
  render: () => <InvoiceLineItemsEditorDemo />,
};

export const InvoiceTotalsCardStory: Story = {
  name: 'InvoiceTotalsCard',
  render: () => (
    <div className="max-w-sm">
      <InvoiceTotalsCard
        subtotalMinor="450000"
        discountMinor="25000"
        taxMinor="76500"
        totalMinor="501500"
        paidMinor="200000"
        balanceDueMinor="301500"
      />
    </div>
  ),
};

export const InvoicePreviewStory: Story = {
  name: 'InvoicePreview',
  render: () => (
    <div className="max-w-3xl">
      <InvoicePreview
        invoiceNumber="INV-2026-042"
        status="partially_paid"
        issueDate="2026-12-01"
        dueDate="2026-12-15"
        seller={{
          name: 'Workspace OS Pvt Ltd',
          taxId: '29ABCDE1234F1Z5',
          address: 'Bengaluru, KA',
          email: 'billing@workspace.test',
        }}
        buyer={{
          name: 'Acme Industries',
          taxId: '27XYZAB5678G1Z2',
          address: 'Mumbai, MH',
          email: 'ap@acme.test',
        }}
        lines={[
          { id: '1', description: 'Platform Subscription', hsnSac: '998315', quantity: '1', unitPriceMinor: '500000', taxMinor: '90000', totalMinor: '590000' },
        ]}
        subtotalMinor="500000"
        taxMinor="90000"
        totalMinor="590000"
        notes="Thank you for your business. Please remit within 15 days."
      />
    </div>
  ),
};

export const PaymentReceiptCardStory: Story = {
  name: 'PaymentReceiptCard',
  render: () => (
    <div className="max-w-md">
      <PaymentReceiptCard
        receiptNumber="RCPT-2026-109"
        receivedDate="2026-12-12"
        paymentMethod="NEFT"
        reference="UTR99881122"
        amountMinor="300000"
        allocations={[
          { invoiceId: 'inv-42', invoiceNumber: 'INV-2026-042', allocatedMinor: '300000' },
        ]}
      />
    </div>
  ),
};
