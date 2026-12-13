import React from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { ActivityFeed, type TimelineEntry } from "../Timeline";
import { Button } from "../Button";
import { Card } from "../FeedbackContainers";
import { MoneyDisplay } from "../Money";
import { PageHeader } from "../NavigationLayout";
import { StatusPill } from "../StatusIndicators";
import type { LeadItem } from './LeadBoard';

export interface LeadDetailProps {
  lead: LeadItem & { email?: string; phone?: string; source?: string };
  activities: TimelineEntry[];
  onConvert?: () => void;
  onEdit?: () => void;
}

export const LeadDetail: React.FC<LeadDetailProps> = ({
  lead,
  activities,
  onConvert,
  onEdit,
}) => {

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={lead.name}
        subtitle={lead.company}
        actions={
          <>
            {onEdit && (
              <Button size="sm" variant="outline" onClick={onEdit}>
                {'Edit'}
              </Button>
            )}
            {onConvert && (
              <Button
                size="sm"
                icon={<ArrowRightLeft className="w-3.5 h-3.5" />}
                onClick={onConvert}
              >
                {'Convert'}
              </Button>
            )}
          </>
        }
      />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card title={'Summary'}>
          <div className="flex flex-col gap-2 text-sm">
            <div className="flex justify-between">
              <span className="opacity-70">{'Stage'}</span>
              <StatusPill label={lead.stageLabel} tone="info" />
            </div>
            <div className="flex justify-between">
              <span className="opacity-70">{'Value'}</span>
              <MoneyDisplay minorUnits={lead.valueMinor} currency={lead.currency} />
            </div>
            {lead.email && (
              <div className="flex justify-between">
                <span className="opacity-70">{'Email'}</span>
                <span>{lead.email}</span>
              </div>
            )}
            {lead.phone && (
              <div className="flex justify-between">
                <span className="opacity-70">{'Phone'}</span>
                <span>{lead.phone}</span>
              </div>
            )}
          </div>
        </Card>
        <Card
          title={'Activity'}
          className="md:col-span-2"
        >
          <ActivityFeed
            entries={activities}
            emptyLabel={'No activity recorded'}
          />
        </Card>
      </div>
    </div>
  );
};
