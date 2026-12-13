import React from 'react';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { Button } from './Button';

export interface CardProps {
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const Card: React.FC<CardProps> = ({
  title,
  subtitle,
  actions,
  children,
  className = '',
}) => (
  <section
    className={`rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col gap-3 ${className}`.trim()}
  >
    {(title || actions) && (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          {title && <h3 className="text-sm font-semibold">{title}</h3>}
          {subtitle && <p className="text-xs opacity-70">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    )}
    {children}
  </section>
);

export interface ErrorStateProps {
  title: string;
  description?: string;
  retryLabel?: string;
  onRetry?: () => void;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title,
  description,
  retryLabel = 'Retry',
  onRetry,
}) => (
  <div className="p-6 rounded-lg border border-rose-500/30 bg-rose-500/5 flex flex-col items-center text-center gap-2">
    <AlertTriangle className="w-7 h-7 text-rose-500" />
    <h3 className="text-sm font-semibold">{title}</h3>
    {description && <p className="text-xs opacity-75 max-w-md">{description}</p>}
    {onRetry && (
      <Button size="sm" variant="outline" onClick={onRetry}>
        {retryLabel}
      </Button>
    )}
  </div>
);

export interface PermissionDeniedProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export const PermissionDenied: React.FC<PermissionDeniedProps> = ({
  title,
  description,
  action,
}) => (
  <div className="p-6 rounded-lg border border-amber-500/30 bg-amber-500/5 flex flex-col items-center text-center gap-2">
    <ShieldAlert className="w-7 h-7 text-amber-500" />
    <h3 className="text-sm font-semibold">{title}</h3>
    {description && <p className="text-xs opacity-75 max-w-md">{description}</p>}
    {action}
  </div>
);
