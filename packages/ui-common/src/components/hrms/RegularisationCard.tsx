import React from 'react';
import { Clock } from 'lucide-react';
import { Button } from '../Button';
import { Card } from '../FeedbackContainers';
import { StatusPill, type StatusTone } from '../StatusIndicators';

export interface RegularisationCardProps {
  employeeName: string;
  date: string;
  requestedIn: string;
  requestedOut: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  canApprove?: boolean;
  onApprove?: () => void;
  onReject?: () => void;
}

const TONE: Record<RegularisationCardProps['status'], StatusTone> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
};

export const RegularisationCard: React.FC<RegularisationCardProps> = ({
  employeeName,
  date,
  requestedIn,
  requestedOut,
  reason,
  status,
  canApprove = false,
  onApprove,
  onReject,
}) => (
  <Card
    title={employeeName}
    subtitle={`Attendance regularisation · ${date}`}
    actions={<StatusPill label={status} tone={TONE[status]} />}
  >
    <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
      <Clock size={14} aria-hidden="true" />
      <span>In: {requestedIn} · Out: {requestedOut}</span>
    </div>
    <p className="text-sm m-0">{reason}</p>
    {canApprove && status === 'pending' && (
      <div className="flex items-center gap-2">
        {onApprove && <Button size="sm" variant="primary" onClick={onApprove}>Approve</Button>}
        {onReject && <Button size="sm" variant="outline" onClick={onReject}>Reject</Button>}
      </div>
    )}
  </Card>
);
