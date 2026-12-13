import React from 'react';
import { Check, Info, X } from 'lucide-react';
import { Button } from '../Button';
import { Card } from '../FeedbackContainers';
import { MoneyDisplay } from '../Money';
import { Badge, type StatusTone } from '../StatusIndicators';

export interface PlanCardProps {
  name: string;
  priceMinor: string;
  currency?: string;
  intervalLabel?: string;
  features: string[];
  highlighted?: boolean;
  current?: boolean;
  onSelect?: () => void;
}

export const PlanCard: React.FC<PlanCardProps> = ({
  name,
  priceMinor,
  currency = 'INR',
  intervalLabel = '/ month',
  features,
  highlighted = false,
  current = false,
  onSelect,
}) => (
  <Card
    title={name}
    actions={current ? <Badge tone="success">Current</Badge> : undefined}
    className={highlighted ? 'border-[var(--accent)]' : ''}
  >
    <div className="text-xl font-semibold">
      <MoneyDisplay minorUnits={priceMinor} currency={currency} />{' '}
      <span className="text-xs font-normal text-[var(--text-muted)]">{intervalLabel}</span>
    </div>
    <ul className="flex flex-col gap-1.5 text-xs">
      {features.map((f) => (
        <li key={f} className="flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
          <span>{f}</span>
        </li>
      ))}
    </ul>
    {onSelect && (
      <Button size="sm" variant={highlighted ? 'primary' : 'outline'} disabled={current} onClick={onSelect}>
        {current ? 'Active plan' : 'Select plan'}
      </Button>
    )}
  </Card>
);

const BANNER_CLS: Record<StatusTone, string> = {
  info: 'border-sky-500/30 bg-sky-500/10',
  success: 'border-emerald-500/30 bg-emerald-500/10',
  warning: 'border-amber-500/30 bg-amber-500/10',
  danger: 'border-rose-500/30 bg-rose-500/10',
  neutral: 'border-[var(--border)] bg-[var(--surface-soft)]',
};

export const GlobalBanner: React.FC<{
  message: string;
  tone?: StatusTone;
  onDismiss?: () => void;
}> = ({ message, tone = 'info', onDismiss }) => (
  <div
    role="status"
    className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-3 text-xs ${BANNER_CLS[tone]}`}
  >
    <div className="flex items-center gap-2">
      <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
    {onDismiss && (
      <button type="button" aria-label="Dismiss" onClick={onDismiss} className="opacity-70 hover:opacity-100">
        <X className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);
