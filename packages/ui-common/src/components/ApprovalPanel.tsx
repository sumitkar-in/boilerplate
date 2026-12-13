import React from 'react';
import { CheckCircle2, Send, XCircle } from 'lucide-react';
import { Button } from './Button';
import { StatusPill, type StatusTone } from './StatusIndicators';

export type ApprovalStatus = 'draft' | 'pending' | 'approved' | 'rejected';

const STATUS_TONE: Record<ApprovalStatus, StatusTone> = {
  draft: 'neutral',
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
};

export interface ApprovalPanelProps {
  status: ApprovalStatus;
  statusLabel: string;
  reason?: string;
  reasonPlaceholder?: string;
  requestLabel?: string;
  approveLabel?: string;
  rejectLabel?: string;
  canRequest?: boolean;
  canDecide?: boolean;
  isSubmitting?: boolean;
  onRequest?: () => void;
  onApprove?: (reason: string) => void;
  onReject?: (reason: string) => void;
}

export const ApprovalPanel: React.FC<ApprovalPanelProps> = ({
  status,
  statusLabel,
  reason: initialReason = '',
  reasonPlaceholder = 'Decision reason...',
  requestLabel = 'Request approval',
  approveLabel = 'Approve',
  rejectLabel = 'Reject',
  canRequest = false,
  canDecide = false,
  isSubmitting = false,
  onRequest,
  onApprove,
  onReject,
}) => {
  const [reason, setReason] = React.useState(initialReason);

  return (
    <div className="p-4 rounded-lg border border-[var(--border)] flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <StatusPill label={statusLabel} tone={STATUS_TONE[status]} />
      </div>
      {canDecide && status === 'pending' && (
        <textarea
          aria-label={reasonPlaceholder}
          className="ui-textarea text-sm"
          rows={2}
          value={reason}
          placeholder={reasonPlaceholder}
          onChange={(e) => setReason(e.target.value)}
        />
      )}
      <div className="flex items-center gap-2 flex-wrap">
        {canRequest && status === 'draft' && onRequest && (
          <Button
            size="sm"
            isLoading={isSubmitting}
            icon={<Send className="w-3.5 h-3.5" />}
            onClick={onRequest}
          >
            {requestLabel}
          </Button>
        )}
        {canDecide && status === 'pending' && onApprove && (
          <Button
            size="sm"
            isLoading={isSubmitting}
            icon={<CheckCircle2 className="w-3.5 h-3.5" />}
            onClick={() => onApprove(reason)}
          >
            {approveLabel}
          </Button>
        )}
        {canDecide && status === 'pending' && onReject && (
          <Button
            size="sm"
            variant="danger"
            isLoading={isSubmitting}
            disabled={!reason.trim()}
            icon={<XCircle className="w-3.5 h-3.5" />}
            onClick={() => onReject(reason)}
          >
            {rejectLabel}
          </Button>
        )}
      </div>
    </div>
  );
};
