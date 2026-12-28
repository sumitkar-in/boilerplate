import React, { useState } from 'react';
import { Lock, Unlock } from 'lucide-react';
import { Button } from '../Button';
import { Card } from '../FeedbackContainers';
import { Input } from '../FormControls';
import { StatusPill } from '../StatusIndicators';
import { localDay } from '../../dates';

export interface PeriodLockFormCardProps {
  lockedThrough: string | null;
  canConfigure: boolean;
  busy?: boolean;
  maxDate?: string;
  title?: string;
  lockedLabel?: string;
  notLockedLabel?: string;
  lockDateLabel?: string;
  reasonLabel?: string;
  reasonHint?: string;
  lockLabel?: string;
  unlockLabel?: string;
  onApply: (lockedThrough: string | null, reason: string) => Promise<boolean | void> | boolean | void;
}

export const PeriodLockFormCard: React.FC<PeriodLockFormCardProps> = ({
  lockedThrough,
  canConfigure,
  busy = false,
  maxDate = localDay(),
  title = 'Period lock',
  lockedLabel,
  notLockedLabel = 'No period is locked.',
  lockDateLabel = 'Lock through',
  reasonLabel = 'Reason',
  reasonHint = 'A reason is required when reopening a locked period.',
  lockLabel = 'Lock',
  unlockLabel = 'Unlock',
  onApply,
}) => {
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');

  async function submit(next: string | null) {
    const ok = await onApply(next, reason);
    if (ok !== false) {
      setDate('');
      setReason('');
    }
  }

  return (
    <Card
      title={title}
      actions={
        <StatusPill
          label={
            lockedThrough
              ? (lockedLabel ?? `Locked through ${lockedThrough}`)
              : notLockedLabel
          }
          tone={lockedThrough ? 'warning' : 'success'}
        />
      }
    >
      {canConfigure && (
        <div className="flex flex-col gap-3 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              type="date"
              label={lockDateLabel}
              value={date}
              max={maxDate}
              onChange={(e) => setDate(e.target.value)}
            />
            <Input
              label={reasonLabel}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <p className="text-xs text-[var(--text-muted)]">{reasonHint}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              disabled={busy || !date}
              icon={<Lock className="w-3.5 h-3.5" aria-hidden="true" />}
              onClick={() => void submit(date)}
            >
              {lockLabel}
            </Button>
            {lockedThrough && (
              <Button
                variant="ghost"
                disabled={busy}
                icon={<Unlock className="w-3.5 h-3.5" aria-hidden="true" />}
                onClick={() => void submit(null)}
              >
                {unlockLabel}
              </Button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
};
