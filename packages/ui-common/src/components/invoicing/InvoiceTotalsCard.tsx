import React from 'react';
import { Card } from '../FeedbackContainers';
import { MoneyDisplay } from '../Money';

export interface InvoiceTotalsCardProps {
  subtotalMinor: string;
  discountMinor?: string;
  taxMinor: string;
  roundingMinor?: string;
  totalMinor: string;
  paidMinor?: string;
  balanceDueMinor?: string;
  currency?: string;
  title?: string;
}

export const InvoiceTotalsCard: React.FC<InvoiceTotalsCardProps> = ({
  subtotalMinor,
  discountMinor,
  taxMinor,
  roundingMinor,
  totalMinor,
  paidMinor,
  balanceDueMinor,
  currency = 'INR',
  title = 'Summary',
}) => (
  <Card title={title}>
    <dl className="flex flex-col gap-2 text-sm m-0">
      <div className="flex items-center justify-between">
        <dt className="text-[var(--text-muted)]">Subtotal</dt>
        <dd className="m-0 font-medium">
          <MoneyDisplay minorUnits={subtotalMinor} currency={currency} />
        </dd>
      </div>
      {discountMinor && discountMinor !== '0' && (
        <div className="flex items-center justify-between">
          <dt className="text-[var(--text-muted)]">Discount</dt>
          <dd className="m-0 font-medium text-emerald-700 dark:text-emerald-300">
            -<MoneyDisplay minorUnits={discountMinor} currency={currency} />
          </dd>
        </div>
      )}
      <div className="flex items-center justify-between">
        <dt className="text-[var(--text-muted)]">Tax</dt>
        <dd className="m-0 font-medium">
          <MoneyDisplay minorUnits={taxMinor} currency={currency} />
        </dd>
      </div>
      {roundingMinor && roundingMinor !== '0' && (
        <div className="flex items-center justify-between">
          <dt className="text-[var(--text-muted)]">Rounding</dt>
          <dd className="m-0 font-medium">
            <MoneyDisplay minorUnits={roundingMinor} currency={currency} />
          </dd>
        </div>
      )}
      <div className="flex items-center justify-between border-t border-[var(--border)] pt-2 font-semibold text-base text-[var(--text-h)]">
        <dt>Grand Total</dt>
        <dd className="m-0">
          <MoneyDisplay minorUnits={totalMinor} currency={currency} />
        </dd>
      </div>
      {paidMinor && paidMinor !== '0' && (
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <dt>Amount Paid</dt>
          <dd className="m-0">
            <MoneyDisplay minorUnits={paidMinor} currency={currency} />
          </dd>
        </div>
      )}
      {balanceDueMinor !== undefined && (
        <div className="flex items-center justify-between border-t border-[var(--border)] pt-2 font-semibold text-[var(--accent)]">
          <dt>Balance Due</dt>
          <dd className="m-0">
            <MoneyDisplay minorUnits={balanceDueMinor} currency={currency} />
          </dd>
        </div>
      )}
    </dl>
  </Card>
);
