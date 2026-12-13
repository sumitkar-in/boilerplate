import React from 'react';
import { MoneyDisplay } from '../Money';
import { StatusPill, type StatusTone } from '../StatusIndicators';

export interface PrintableBillProps {
  billNo: string;
  partyCode: string;
  partyName: string;
  directionLabel: string;
  voucherNumber: string;
  billDate: string;
  dueDate: string;
  currency: string;
  amountMinor: string;
  allocatedMinor: string;
  outstandingMinor: string;
  statusLabel: string;
  statusTone?: StatusTone;
  labels?: {
    party?: string;
    direction?: string;
    voucher?: string;
    billDate?: string;
    dueDate?: string;
    amount?: string;
    allocated?: string;
    outstanding?: string;
  };
}

export const PrintableBillView: React.FC<PrintableBillProps> = ({
  billNo,
  partyCode,
  partyName,
  directionLabel,
  voucherNumber,
  billDate,
  dueDate,
  currency,
  amountMinor,
  allocatedMinor,
  outstandingMinor,
  statusLabel,
  statusTone = 'info',
  labels = {},
}) => (
  <article className="flex flex-col gap-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 text-[var(--text)] print:border-0 print:p-0 print:shadow-none">
    <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] m-0">
          {directionLabel}
        </p>
        <h2 className="text-xl font-bold text-[var(--text-h)] m-0 mt-0.5">{billNo}</h2>
        <p className="text-xs text-[var(--text-muted)] m-0 mt-1">
          {labels.voucher ?? 'Voucher'}: <strong className="text-[var(--text-h)]">{voucherNumber}</strong>
        </p>
      </div>
      <div className="flex flex-col items-end gap-1.5 text-xs">
        <StatusPill label={statusLabel} tone={statusTone} />
        <span className="text-[var(--text-muted)]">
          {labels.billDate ?? 'Bill date'}: <strong className="text-[var(--text-h)]">{billDate}</strong>
        </span>
        <span className="text-[var(--text-muted)]">
          {labels.dueDate ?? 'Due date'}: <strong className="text-[var(--text-h)]">{dueDate}</strong>
        </span>
      </div>
    </header>

    <div className="rounded-md border border-[var(--border)] bg-[var(--surface-soft)] px-4 py-3 text-sm">
      <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-1">
        {labels.party ?? 'Party'}
      </div>
      <div className="font-semibold text-[var(--text-h)]">
        {partyCode} · {partyName}
      </div>
    </div>

    <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
      <table className="w-full text-sm border-collapse">
        <thead className="bg-[var(--view-header)] border-b border-[var(--border)] text-xs font-semibold text-[var(--text-muted)]">
          <tr>
            <th className="px-4 py-2.5 text-start">{labels.amount ?? 'Bill Amount'}</th>
            <th className="px-4 py-2.5 text-end">{labels.allocated ?? 'Settled / Allocated'}</th>
            <th className="px-4 py-2.5 text-end">{labels.outstanding ?? 'Outstanding'}</th>
          </tr>
        </thead>
        <tbody>
          <tr className="text-[var(--text-h)] font-semibold">
            <td className="px-4 py-3 text-start">
              <MoneyDisplay minorUnits={amountMinor} currency={currency} />
            </td>
            <td className="px-4 py-3 text-end">
              <MoneyDisplay minorUnits={allocatedMinor} currency={currency} />
            </td>
            <td className="px-4 py-3 text-end text-[var(--accent)]">
              <MoneyDisplay minorUnits={outstandingMinor} currency={currency} />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </article>
);
