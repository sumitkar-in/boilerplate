import React from 'react';
import { Check, ChevronRight } from 'lucide-react';

export interface TabItem {
  id: string;
  label: string;
  badge?: React.ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  className?: string;
}

export const Tabs: React.FC<TabsProps> = ({ items, activeId, onChange, className = '' }) => (
  <div
    role="tablist"
    onKeyDown={(e) => {
      const idx = items.findIndex((i) => i.id === activeId);
      if (idx < 0) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const isRtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
        const dir = e.key === 'ArrowRight' ? (isRtl ? -1 : 1) : (isRtl ? 1 : -1);
        const next = items[(idx + dir + items.length) % items.length];
        if (next && !next.disabled) onChange(next.id);
      } else if (e.key === 'Home' && items[0] && !items[0].disabled) {
        onChange(items[0].id);
      } else if (e.key === 'End') {
        const last = items[items.length - 1];
        if (last && !last.disabled) onChange(last.id);
      }
    }}
    className={`flex items-center gap-1 max-md:overflow-x-auto border-b border-[var(--border)] ${className}`.trim()}
  >
    {items.map((item) => {
      const active = item.id === activeId;
      return (
        <button
          key={item.id}
          role="tab"
          type="button"
          tabIndex={active ? 0 : -1}
          aria-selected={active}
          disabled={item.disabled}
          onClick={() => onChange(item.id)}
          className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors flex max-md:shrink-0 items-center gap-1.5 max-md:whitespace-nowrap ${
            active
              ? 'border-current text-[var(--accent,#0ea5e9)]'
              : 'border-transparent opacity-70 hover:opacity-100'
          }`}
        >
          <span>{item.label}</span>
          {item.badge}
        </button>
      );
    })}
  </div>
);

export interface BreadcrumbItem {
  label: string;
  href?: string;
  onClick?: () => void;
}

export const Breadcrumbs: React.FC<{ items: BreadcrumbItem[]; className?: string }> = ({
  items,
  className = '',
}) => (
  <nav aria-label="Breadcrumb" className={`flex items-center gap-1 text-xs opacity-75 ${className}`.trim()}>
    {items.map((item, idx) => (
      <React.Fragment key={`${item.label}-${idx}`}>
        {idx > 0 && <ChevronRight className="w-3.5 h-3.5 opacity-60" />}
        {item.onClick ? (
          <button type="button" onClick={item.onClick} className="hover:underline">
            {item.label}
          </button>
        ) : item.href ? (
          <a href={item.href} className="hover:underline">
            {item.label}
          </a>
        ) : (
          <span
            aria-current={idx === items.length - 1 ? 'page' : undefined}
            className="font-medium opacity-100"
          >
            {item.label}
          </span>
        )}
      </React.Fragment>
    ))}
  </nav>
);

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  breadcrumbs,
  actions,
}) => (
  <header className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[var(--border)]">
    <div className="flex flex-col gap-1">
      {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}
      <h1 className="text-xl font-semibold">{title}</h1>
      {subtitle && <p className="text-sm opacity-70">{subtitle}</p>}
    </div>
    {actions && <div className="flex items-center gap-2">{actions}</div>}
  </header>
);

export interface StepItem {
  id: string;
  label: string;
}

export const Stepper: React.FC<{
  steps: StepItem[];
  currentIndex: number;
  onStepClick?: (index: number) => void;
}> = ({ steps, currentIndex, onStepClick }) => (
  <ol className="flex items-center gap-3 flex-wrap">
    {steps.map((step, idx) => {
      const done = idx < currentIndex;
      const active = idx === currentIndex;
      return (
        <li key={step.id} className="flex items-center gap-2">
          <button
            type="button"
            disabled={!onStepClick}
            aria-current={active ? 'step' : undefined}
            onClick={() => onStepClick?.(idx)}
            className={`w-6 h-6 rounded-full text-xs font-semibold flex items-center justify-center border ${
              done
                ? 'bg-emerald-600 text-white border-emerald-600'
                : active
                  ? 'border-[var(--accent,#0ea5e9)] text-[var(--accent,#0ea5e9)]'
                  : 'border-[var(--border)] opacity-60'
            }`}
          >
            {done ? <Check className="w-3.5 h-3.5" /> : idx + 1}
          </button>
          <span className={`text-sm ${active ? 'font-semibold' : 'opacity-70'}`}>{step.label}</span>
        </li>
      );
    })}
  </ol>
);

export interface WizardProps {
  steps: Array<StepItem & { content: React.ReactNode }>;
  currentIndex: number;
  onStepChange: (index: number) => void;
  footer?: React.ReactNode;
}

export const Wizard: React.FC<WizardProps> = ({
  steps,
  currentIndex,
  onStepChange,
  footer,
}) => (
  <div className="flex flex-col gap-4">
    <Stepper steps={steps} currentIndex={currentIndex} onStepClick={onStepChange} />
    <div>{steps[currentIndex]?.content}</div>
    {footer}
  </div>
);
