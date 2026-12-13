import React from 'react';
import { Lock, Unlock } from 'lucide-react';
import { Button } from "../Button";
import { Card } from "../FeedbackContainers";
import { StatusPill } from "../StatusIndicators";

export interface PeriodLockControlProps {
  periodName: string;
  locked: boolean;
  lockedBy?: string;
  onToggleLock: (nextLocked: boolean) => void;
}

export const PeriodLockControl: React.FC<PeriodLockControlProps> = ({
  periodName,
  locked,
  lockedBy,
  onToggleLock,
}) => {

  return (
    <Card
      title={periodName}
      subtitle={lockedBy ? `Locked by ${lockedBy}` : undefined}
      actions={
        <div className="flex items-center gap-2">
          <StatusPill
            label={
              locked
                ? 'Locked'
                : 'Open'
            }
            tone={locked ? 'warning' : 'success'}
          />
          <Button
            size="sm"
            variant="outline"
            icon={locked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            onClick={() => onToggleLock(!locked)}
          >
            {locked
              ? 'Unlock'
              : 'Lock'}
          </Button>
        </div>
      }
    >
      <p className="text-xs opacity-75">
        {`Locking prevents new postings or edits within this fiscal period.`}
      </p>
    </Card>
  );
};
