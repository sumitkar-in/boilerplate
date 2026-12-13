import React, { useState } from 'react';
import { ChevronDown, ChevronRight, FileText, Paperclip, ScrollText } from 'lucide-react';
import { Button } from '../Button';
import { Card } from '../FeedbackContainers';
import { Textarea } from '../FormControls';

export interface DocumentMoreAccordionProps {
  notes: string;
  terms: string;
  attachmentCount?: number;
  onNotesChange: (value: string) => void;
  onTermsChange: (value: string) => void;
  onAttachClick?: () => void;
  onEWayBillClick?: () => void;
  onEInvoiceClick?: () => void;
}

export const DocumentMoreAccordion: React.FC<DocumentMoreAccordionProps> = ({
  notes,
  terms,
  attachmentCount = 0,
  onNotesChange,
  onTermsChange,
  onAttachClick,
  onEWayBillClick,
  onEInvoiceClick,
}) => {
  const [openSection, setOpenSection] = useState<'notes' | 'terms' | null>(null);
  const toggle = (key: 'notes' | 'terms') =>
    setOpenSection((cur) => (cur === key ? null : key));

  return (
    <Card title="More…">
      <div className="flex flex-col divide-y divide-[var(--border)]">
        <div className="py-2">
          <button
            type="button"
            aria-expanded={openSection === 'notes'}
            onClick={() => toggle('notes')}
            className="flex w-full items-center justify-between gap-2 text-sm text-[var(--text-h)] hover:text-[var(--accent)]"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <FileText size={14} className="text-[var(--text-muted)]" aria-hidden="true" />
              Notes
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              Add note to customer
              {openSection === 'notes' ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </span>
          </button>
          {openSection === 'notes' && (
            <div className="pt-2">
              <Textarea rows={2} aria-label="Customer notes" value={notes} onChange={(e) => onNotesChange(e.target.value)} />
            </div>
          )}
        </div>

        <div className="py-2">
          <button
            type="button"
            aria-expanded={openSection === 'terms'}
            onClick={() => toggle('terms')}
            className="flex w-full items-center justify-between gap-2 text-sm text-[var(--text-h)] hover:text-[var(--accent)]"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <ScrollText size={14} className="text-[var(--text-muted)]" aria-hidden="true" />
              Terms &amp; Conditions
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              Add terms and conditions
              {openSection === 'terms' ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </span>
          </button>
          {openSection === 'terms' && (
            <div className="pt-2">
              <Textarea rows={2} aria-label="Terms and conditions" value={terms} onChange={(e) => onTermsChange(e.target.value)} />
            </div>
          )}
        </div>

        <div className="flex items-center justify-between py-2">
          <span className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-h)]">
            <Paperclip size={14} className="text-[var(--text-muted)]" aria-hidden="true" />
            Attachments
          </span>
          <Button variant="ghost" size="sm" onClick={onAttachClick}>
            {attachmentCount > 0 ? `${attachmentCount} attached` : 'max 5'}
          </Button>
        </div>

        {(onEWayBillClick || onEInvoiceClick) && (
          <div className="flex flex-wrap items-center gap-2 pt-3">
            {onEWayBillClick && (
              <Button variant="outline" size="sm" onClick={onEWayBillClick}>
                E-WayBill
              </Button>
            )}
            {onEInvoiceClick && (
              <Button variant="outline" size="sm" onClick={onEInvoiceClick}>
                E-Invoice
              </Button>
            )}
          </div>
        )}
      </div>
    </Card>
  );
};
