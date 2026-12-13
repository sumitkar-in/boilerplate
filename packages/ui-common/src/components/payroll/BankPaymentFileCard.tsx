import React from 'react';
import { Download } from 'lucide-react';
import { Button } from '../Button';
import { Card } from '../FeedbackContainers';
import { MoneyDisplay } from '../Money';
import { StatusPill, type StatusTone } from '../StatusIndicators';

export interface BankPaymentFileCardProps {
  batchName: string;
  bankFormat: string;
  employeeCount: number;
  totalPayoutMinor: string;
  currency?: string;
  status: 'generated' | 'uploaded' | 'settled';
  onDownload?: () => void;
}

const BATCH_TONE: Record<BankPaymentFileCardProps['status'], StatusTone> = {
  generated: 'info',
  uploaded: 'warning',
  settled: 'success',
};

export const BankPaymentFileCard: React.FC<BankPaymentFileCardProps> = ({
  batchName,
  bankFormat,
  employeeCount,
  totalPayoutMinor,
  currency = 'INR',
  status,
  onDownload,
}) => (
  <Card
    title={batchName}
    subtitle={`${bankFormat} · ${employeeCount} employees`}
    actions={<StatusPill label={status} tone={BATCH_TONE[status]} />}
  >
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <div className="text-xs text-[var(--text-muted)]">Total Payout</div>
        <div className="text-base font-bold text-[var(--text-h)]">
          <MoneyDisplay minorUnits={totalPayoutMinor} currency={currency} />
        </div>
      </div>
      {onDownload && (
        <Button size="sm" variant="outline" onClick={onDownload}>
          <Download size={14} aria-hidden="true" />
          Download File
        </Button>
      )}
    </div>
  </Card>
);
