import React from 'react';
import { Receipt } from 'lucide-react';
import { Card } from '../FeedbackContainers';
import { MoneyDisplay } from '../Money';
import { StatusPill } from '../StatusIndicators';

export interface PaymentAllocationItem {
  invoiceId: string;
  invoiceNumber: string;
  allocatedMinor: string;
}

export interface PaymentReceiptCardProps {
  receiptNumber: string;
  receivedDate: string;
  paymentMethod: string;
  reference?: string;
  amountMinor: string;
  currency?: string;
  allocations?: PaymentAllocationItem[];
}

export const PaymentReceiptCard: React.FC<PaymentReceiptCardProps> = ({
  receiptNumber,
  receivedDate,
  paymentMethod,
  reference,
  amountMinor,
  currency = 'INR',
  allocations = [],
}) => (
  <Card
    title={receiptNumber}
    subtitle={`${receivedDate} · ${paymentMethod}${reference ? ` · Ref: ${reference}` : ''}`}
    actions={<StatusPill label="Received" tone="success" />}
  >
    <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
      <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
        <Receipt size={14} aria-hidden="true" />
        Amount Received
      </span>
      <strong className="text-base font-bold text-[var(--text-h)]">
        <MoneyDisplay minorUnits={amountMinor} currency={currency} />
      </strong>
    </div>
    {allocations.length > 0 && (
      <ul className="flex flex-col gap-1.5 text-xs m-0 p-0 list-none">
        {allocations.map((item) => (
          <li key={item.invoiceId} className="flex items-center justify-between">
            <span className="text-[var(--text-muted)]">Applied to {item.invoiceNumber}</span>
            <MoneyDisplay minorUnits={item.allocatedMinor} currency={currency} />
          </li>
        ))}
      </ul>
    )}
  </Card>
);
