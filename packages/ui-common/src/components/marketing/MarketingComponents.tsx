import React from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { Button } from '../Button';
import { Card } from '../FeedbackContainers';
import { StatusPill, type StatusTone } from '../StatusIndicators';

export interface CampaignItem {
  id: string;
  name: string;
  channel: string;
  status: 'draft' | 'scheduled' | 'sent' | 'failed';
  recipientCount: number;
}

const CAMPAIGN_TONE: Record<CampaignItem['status'], StatusTone> = {
  draft: 'neutral',
  scheduled: 'info',
  sent: 'success',
  failed: 'danger',
};

export const MarketingCampaigns: React.FC<{
  campaigns: CampaignItem[];
  onSend?: (id: string) => void;
}> = ({ campaigns, onSend }) => (
  <Card title="Campaigns">
    <div className="flex flex-col gap-2">
      {campaigns.map((c) => (
        <div
          key={c.id}
          className="p-2.5 rounded border border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex flex-col gap-0.5">
            <span className="font-medium text-sm">{c.name}</span>
            <span className="text-[var(--text-muted)]">
              {c.channel} · {c.recipientCount} recipients
            </span>
          </div>
          <div className="flex items-center gap-2">
            <StatusPill label={c.status} tone={CAMPAIGN_TONE[c.status]} />
            {onSend && c.status === 'draft' && (
              <Button size="sm" icon={<Send className="w-3.5 h-3.5" />} onClick={() => onSend(c.id)}>
                Send
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  </Card>
);

export interface MarketingMessagingProps {
  templateName: string;
  channelLabel?: string;
  body: string;
  variables?: Record<string, string>;
}

export const MarketingMessaging: React.FC<MarketingMessagingProps> = ({
  templateName,
  channelLabel = 'WhatsApp',
  body,
  variables = {},
}) => {
  const rendered = body.replace(/\{\{(\w+)\}\}/g, (_, k) => variables[k] ?? `{{${k}}}`);
  return (
    <Card
      title={templateName}
      subtitle={channelLabel}
      actions={<MessageSquare className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />}
    >
      <div className="p-3 rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] text-sm whitespace-pre-wrap">
        {rendered}
      </div>
    </Card>
  );
};
