import React from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from './Button';
import { Card } from './FeedbackContainers';

export interface AvatarProps {
  name: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg';
  status?: 'online' | 'offline' | 'busy';
}

const SIZE_CLS = { sm: 'w-6 h-6 text-[10px]', md: 'w-9 h-9 text-xs', lg: 'w-12 h-12 text-sm' };
const STATUS_CLS = { online: 'bg-emerald-500', offline: 'bg-slate-400', busy: 'bg-rose-500' };

export const Avatar: React.FC<AvatarProps> = ({ name, src, size = 'md', status }) => {
  const initials = name.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase() || '?';
  return (
    <span
      role="img"
      aria-label={status ? `${name} (${status})` : name}
      className={`relative inline-flex items-center justify-center rounded-full bg-sky-500/15 text-[var(--accent,#0891b2)] font-semibold shrink-0 ${SIZE_CLS[size]}`}
    >
      {src ? <img src={src} alt={name} className="w-full h-full rounded-full object-cover" /> : initials}
      {status && (
        <span className={`absolute bottom-0 end-0 w-2.5 h-2.5 rounded-full ring-2 ring-[var(--surface)] ${STATUS_CLS[status]}`} />
      )}
    </span>
  );
};

export interface DescriptionItem {
  label: string;
  value: React.ReactNode;
}

export const DescriptionList: React.FC<{ items: DescriptionItem[]; columns?: 1 | 2 | 3 }> = ({
  items,
  columns = 2,
}) => (
  <dl className={`grid grid-cols-1 sm:grid-cols-${columns} gap-3`}>
    {items.map((item) => (
      <div key={item.label} className="flex flex-col gap-0.5">
        <dt className="text-xs text-[var(--text-muted)]">{item.label}</dt>
        <dd className="text-sm font-medium">{item.value}</dd>
      </div>
    ))}
  </dl>
);

export const CodeBlock: React.FC<{ code: string; language?: string }> = ({ code, language }) => {
  const [copied, setCopied] = React.useState(false);
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[var(--border)] text-xs text-[var(--text-muted)]">
        <span className="font-mono">{language ?? 'text'}</span>
        <Button
          size="sm"
          variant="ghost"
          icon={copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          onClick={() => {
            void navigator.clipboard?.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <pre className="p-3 text-xs font-mono overflow-x-auto">{code}</pre>
    </div>
  );
};

export interface PivotTableProps {
  title?: string;
  rowHeaders: string[];
  colHeaders: string[];
  values: Record<string, Record<string, string | number>>;
}

export const PivotTable: React.FC<PivotTableProps> = ({ title, rowHeaders, colHeaders, values }) => (
  <Card title={title}>
    <div className="overflow-x-auto">
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
            <th className="py-2 px-2 text-start" />
            {colHeaders.map((c) => (
              <th key={c} className="py-2 px-2 text-end font-medium">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rowHeaders.map((r) => (
            <tr key={r} className="border-b border-[var(--border)]">
              <th className="py-2 px-2 text-start font-medium">{r}</th>
              {colHeaders.map((c) => (
                <td key={c} className="py-2 px-2 text-end tabular-nums">
                  {values[r]?.[c] ?? '0'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </Card>
);

export interface GanttItem {
  id: string;
  label: string;
  startPct: number;
  widthPct: number;
}

export const GanttChart: React.FC<{ title?: string; items: GanttItem[] }> = ({ title, items }) => (
  <Card title={title ?? 'Timeline'}>
    <div className="flex flex-col gap-2">
      {items.map((item) => (
        <div key={item.id} className="flex items-center gap-3 text-xs">
          <span className="w-28 truncate">{item.label}</span>
          <div className="flex-1 h-4 rounded bg-[var(--surface-soft)] relative overflow-hidden">
            <div
              className="absolute top-0.5 bottom-0.5 rounded bg-[var(--accent,#0891b2)]"
              style={{ insetInlineStart: `${item.startPct}%`, width: `${item.widthPct}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  </Card>
);
