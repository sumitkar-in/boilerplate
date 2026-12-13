import React from 'react';

export type StatusTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

const TONE_CLASSES: Record<StatusTone, string> = {
  neutral: 'bg-slate-500/15 text-slate-600 dark:text-slate-300',
  success: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  warning: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  danger: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  info: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
};

export interface StatusPillProps {
  label?: string;
  children?: React.ReactNode;
  tone?: StatusTone;
  dot?: boolean;
  className?: string;
}

export const StatusPill: React.FC<StatusPillProps> = ({
  label,
  children,
  tone = 'neutral',
  dot = true,
  className = '',
}) => (
  <span
    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 ${TONE_CLASSES[tone]} ${className}`.trim()}
  >
    {dot && <span className="w-1.5 h-1.5 rounded-full bg-current" />}
    {label ?? children}
  </span>
);

export interface BadgeProps {
  children: React.ReactNode;
  tone?: StatusTone;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  tone = 'neutral',
  className = '',
}) => (
  <span
    className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${TONE_CLASSES[tone]} ${className}`.trim()}
  >
    {children}
  </span>
);

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  delta?: string;
  deltaTone?: StatusTone;
  icon?: React.ReactNode;
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  delta,
  deltaTone = 'neutral',
  icon,
  className = '',
}) => (
  <div
    className={`ui-card p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex flex-col gap-1.5 ${className}`.trim()}
  >
    <div className="flex items-center justify-between text-xs opacity-70">
      <span>{label}</span>
      {icon}
    </div>
    <div className="text-2xl font-semibold tabular-nums">{value}</div>
    {delta && <Badge tone={deltaTone}>{delta}</Badge>}
  </div>
);
