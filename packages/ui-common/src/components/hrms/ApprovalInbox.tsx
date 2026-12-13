import React from 'react';
import { Check, X } from 'lucide-react';
import { Button } from "../Button";
import { Card } from "../FeedbackContainers";
import { StatusPill } from "../StatusIndicators";

export interface ApprovalInboxItem {
  id: string;
  employeeName: string;
  category: string;
  summary: string;
  requestedAt: string;
}

export interface ApprovalInboxProps {
  items: ApprovalInboxItem[];
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}

export const ApprovalInbox: React.FC<ApprovalInboxProps> = ({
  items,
  onApprove,
  onReject,
}) => {

  return (
    <Card title={'Approval inbox'}>
      {items.length === 0 ? (
        <p className="text-xs opacity-60">{'No pending approvals'}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="p-3 rounded border border-[var(--border)] flex flex-wrap items-center justify-between gap-2"
            >
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <span>{item.employeeName}</span>
                  <StatusPill label={item.category} tone="info" dot={false} />
                </div>
                <span className="text-xs opacity-75">{item.summary}</span>
                <span className="text-[11px] opacity-55">{item.requestedAt}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button size="sm" icon={<Check className="w-3.5 h-3.5" />} onClick={() => onApprove(item.id)}>
                  {'Approve'}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  icon={<X className="w-3.5 h-3.5" />}
                  onClick={() => onReject(item.id)}
                >
                  Reject
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};
