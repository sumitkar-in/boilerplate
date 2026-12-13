import React from 'react';
import { Card } from '../FeedbackContainers';
import { MoneyDisplay } from '../Money';
import { InvoiceStatusBadge, type InvoiceStatus } from './InvoiceStatusBadge';

export interface InvoiceParty {
  name: string;
  taxId?: string;
  address?: string;
  email?: string;
}

export interface InvoicePreviewLine {
  id: string;
  description: string;
  hsnSac?: string;
  quantity: string;
  unitPriceMinor: string;
  taxMinor: string;
  totalMinor: string;
}

export interface InvoicePreviewProps {
  invoiceNumber: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  currency?: string;
  seller: InvoiceParty;
  buyer: InvoiceParty;
  lines: InvoicePreviewLine[];
  subtotalMinor: string;
  taxMinor: string;
  totalMinor: string;
  notes?: string;
}

export const InvoicePreview: React.FC<InvoicePreviewProps> = ({
  invoiceNumber,
  status,
  issueDate,
  dueDate,
  currency = 'INR',
  seller,
  buyer,
  lines,
  subtotalMinor,
  taxMinor,
  totalMinor,
  notes,
}) => (
  <Card>
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-[var(--text-muted)] m-0">Invoice</p>
          <h2 className="text-lg font-bold text-[var(--text-h)] m-0">{invoiceNumber}</h2>
        </div>
        <div className="flex flex-col items-end gap-1 text-xs">
          <InvoiceStatusBadge status={status} />
          <span className="text-[var(--text-muted)]">Issued: {issueDate}</span>
          <span className="text-[var(--text-muted)]">Due: {dueDate}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
        <div>
          <p className="font-semibold text-[var(--text-h)] mb-1">From</p>
          <p className="font-medium m-0">{seller.name}</p>
          {seller.taxId && <p className="text-[var(--text-muted)] m-0">Tax ID: {seller.taxId}</p>}
          {seller.address && <p className="text-[var(--text-muted)] m-0">{seller.address}</p>}
          {seller.email && <p className="text-[var(--text-muted)] m-0">{seller.email}</p>}
        </div>
        <div>
          <p className="font-semibold text-[var(--text-h)] mb-1">Bill To</p>
          <p className="font-medium m-0">{buyer.name}</p>
          {buyer.taxId && <p className="text-[var(--text-muted)] m-0">Tax ID: {buyer.taxId}</p>}
          {buyer.address && <p className="text-[var(--text-muted)] m-0">{buyer.address}</p>}
          {buyer.email && <p className="text-[var(--text-muted)] m-0">{buyer.email}</p>}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
              <th className="text-start py-2 font-semibold">Item</th>
              <th className="text-start py-2 font-semibold">HSN/SAC</th>
              <th className="text-end py-2 font-semibold">Qty</th>
              <th className="text-end py-2 font-semibold">Rate</th>
              <th className="text-end py-2 font-semibold">Tax</th>
              <th className="text-end py-2 font-semibold">Total</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.id} className="border-b border-[var(--border)] last:border-b-0">
                <td className="py-2 font-medium">{line.description}</td>
                <td className="py-2 text-[var(--text-muted)]">{line.hsnSac ?? '-'}</td>
                <td className="py-2 text-end">{line.quantity}</td>
                <td className="py-2 text-end"><MoneyDisplay minorUnits={line.unitPriceMinor} currency={currency} /></td>
                <td className="py-2 text-end"><MoneyDisplay minorUnits={line.taxMinor} currency={currency} /></td>
                <td className="py-2 text-end font-semibold"><MoneyDisplay minorUnits={line.totalMinor} currency={currency} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col items-end gap-1 text-xs border-t border-[var(--border)] pt-3">
        <div>Subtotal: <MoneyDisplay minorUnits={subtotalMinor} currency={currency} /></div>
        <div>Tax: <MoneyDisplay minorUnits={taxMinor} currency={currency} /></div>
        <div className="text-sm font-bold text-[var(--text-h)]">
          Total: <MoneyDisplay minorUnits={totalMinor} currency={currency} />
        </div>
      </div>

      {notes && <p className="text-xs text-[var(--text-muted)] m-0 border-t border-[var(--border)] pt-3">{notes}</p>}
    </div>
  </Card>
);
