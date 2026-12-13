import React from 'react';
import { Eye } from 'lucide-react';
import { Badge } from '../StatusIndicators';

export interface DocumentPreviewPaneProps {
  title: string;
  labels?: string[];
  sanitizedHtml: string;
  readingLabel?: string;
  ariaLabel?: string;
}

export const DocumentPreviewPane: React.FC<DocumentPreviewPaneProps> = ({
  title,
  labels = [],
  sanitizedHtml,
  readingLabel = 'Reading',
  ariaLabel = 'Document reader',
}) => (
  <article className="flex flex-col gap-3 text-[var(--text)]" aria-label={ariaLabel}>
    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
      <span className="inline-flex items-center gap-1.5 font-medium">
        <Eye size={14} aria-hidden="true" /> {readingLabel}
      </span>
      {labels.map((item) => (
        <Badge key={item} tone="neutral">{item}</Badge>
      ))}
    </div>
    <h1 className="text-xl font-semibold text-[var(--text-h)]">{title}</h1>
    <div
      className="prose prose-sm max-w-none text-[var(--text)] leading-relaxed"
      dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
    />
  </article>
);
