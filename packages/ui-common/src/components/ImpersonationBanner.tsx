import React, { type ReactNode } from 'react';
import { Eye, LogOut } from 'lucide-react';

export interface ImpersonationBannerProps {
  label: string;
  details: string;
  meta?: ReactNode;
  exitLabel?: string;
  exitingLabel?: string;
  isExiting?: boolean;
  onExit: () => void;
  className?: string;
}

export const ImpersonationBanner: React.FC<ImpersonationBannerProps> = ({
  label,
  details,
  meta,
  exitLabel = 'Exit impersonation',
  exitingLabel = 'Exiting...',
  isExiting = false,
  onExit,
  className = '',
}) => (
  <div
    className={`impersonation-banner flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--warning)] bg-[var(--warning-bg)] px-3 py-2 text-xs text-[var(--text-h)] ${className}`.trim()}
    role="status"
  >
    <div className="flex flex-wrap items-center gap-2 min-w-0">
      <span className="impersonation-banner__icon inline-flex items-center text-[var(--warning)]" aria-hidden="true">
        <Eye size={14} />
      </span>
      <span className="impersonation-banner__label font-semibold">{label}</span>
      <span className="impersonation-banner__details flex flex-wrap items-center gap-1.5">
        <span>{details}</span>
        {meta && <span className="impersonation-banner__meta text-[var(--text-muted)]">{meta}</span>}
      </span>
    </div>
    <button
      type="button"
      className="impersonation-banner__exit inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-60"
      onClick={onExit}
      disabled={isExiting}
    >
      <LogOut size={12} aria-hidden="true" />
      <span>{isExiting ? exitingLabel : exitLabel}</span>
    </button>
  </div>
);
