import React from 'react';
import { StatusPill, type StatusTone } from '../StatusIndicators';

export type InvoiceStatus =
  | 'draft'
  | 'issued'
  | 'sent'
  | 'partially_paid'
  | 'paid'
  | 'overdue'
  | 'void';

const STATUS_TONE: Record<InvoiceStatus, StatusTone> = {
  draft: 'neutral',
  issued: 'info',
  sent: 'info',
  partially_paid: 'warning',
  paid: 'success',
  overdue: 'danger',
  void: 'neutral',
};

const DEFAULT_LABELS: Record<InvoiceStatus, string> = {
  draft: 'Draft',
  issued: 'Issued',
  sent: 'Sent',
  partially_paid: 'Partially Paid',
  paid: 'Paid',
  overdue: 'Overdue',
  void: 'Void',
};

export interface InvoiceStatusBadgeProps {
  status: InvoiceStatus;
  label?: string;
  className?: string;
}

export const InvoiceStatusBadge: React.FC<InvoiceStatusBadgeProps> = ({
  status,
  label,
  className,
}) => (
  <StatusPill
    label={label ?? DEFAULT_LABELS[status]}
    tone={STATUS_TONE[status]}
    className={className}
  />
);
