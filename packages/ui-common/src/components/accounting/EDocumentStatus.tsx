import React from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from "../Button";
import { Card } from "../FeedbackContainers";
import { StatusPill, type StatusTone } from "../StatusIndicators";

export type EDocState = 'submitted' | 'accepted' | 'rejected';

const EDOC_TONE: Record<EDocState, StatusTone> = {
  submitted: 'warning',
  accepted: 'success',
  rejected: 'danger',
};

export interface EDocumentStatusProps {
  documentNo: string;
  irn?: string;
  status: EDocState;
  errorMessage?: string;
  onRetry?: () => void;
}

export const EDocumentStatus: React.FC<EDocumentStatusProps> = ({
  documentNo,
  irn,
  status,
  errorMessage,
  onRetry,
}) => {

  return (
    <Card
      title={documentNo}
      actions={
        <StatusPill
          label={status}
          tone={EDOC_TONE[status]}
        />
      }
    >
      {irn && (
        <div className="text-xs font-mono opacity-75">
          {'IRN'}: {irn}
        </div>
      )}
      {status === 'rejected' && errorMessage && (
        <p className="text-xs text-rose-500">{errorMessage}</p>
      )}
      {status === 'rejected' && onRetry && (
        <div>
          <Button size="sm" variant="outline" icon={<RefreshCw className="w-3.5 h-3.5" />} onClick={onRetry}>
            {'Resubmit'}
          </Button>
        </div>
      )}
    </Card>
  );
};
