import React from 'react';
import { ArrowLeft, Settings } from 'lucide-react';
import { Button } from '../Button';
import { Input, Select } from '../FormControls';

export interface DocumentCreatorHeaderProps {
  title: string;
  subtitle?: string;
  seriesPrefix: string;
  documentNumber: string;
  docType: string;
  docTypeOptions: Array<{ value: string; label: string }>;
  dispatchFrom: string;
  dispatchOptions: Array<{ value: string; label: string }>;
  bankAccount: string;
  bankOptions: Array<{ value: string; label: string }>;
  issueDate: string;
  dueDate: string;
  saving?: boolean;
  onBack?: () => void;
  onSeriesChange: (value: string) => void;
  onNumberChange: (value: string) => void;
  onDocTypeChange: (value: string) => void;
  onDispatchChange: (value: string) => void;
  onBankChange: (value: string) => void;
  onIssueDateChange: (value: string) => void;
  onDueDateChange: (value: string) => void;
  onOpenSettings?: () => void;
  onSave: () => void;
}

export const DocumentCreatorHeader: React.FC<DocumentCreatorHeaderProps> = ({
  title,
  subtitle,
  seriesPrefix,
  documentNumber,
  docType,
  docTypeOptions,
  dispatchFrom,
  dispatchOptions,
  bankAccount,
  bankOptions,
  issueDate,
  dueDate,
  saving = false,
  onBack,
  onSeriesChange,
  onNumberChange,
  onDocTypeChange,
  onDispatchChange,
  onBankChange,
  onIssueDateChange,
  onDueDateChange,
  onOpenSettings,
  onSave,
}) => (
  <header className="flex flex-col gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3.5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        {onBack && (
          <Button variant="ghost" size="sm" onClick={onBack} aria-label="Back">
            <ArrowLeft size={16} aria-hidden="true" />
          </Button>
        )}
        <div>
          <h1 className="text-base font-semibold text-[var(--text-h)] m-0">{title}</h1>
          {subtitle && <p className="text-xs text-[var(--text-muted)] m-0">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-1.5 [&_.ui-field]:mb-0!">
          <div className="w-24">
            <Input aria-label="Series prefix" value={seriesPrefix} onChange={(e) => onSeriesChange(e.target.value)} />
          </div>
          <div className="w-20">
            <Input aria-label="Document number" value={documentNumber} onChange={(e) => onNumberChange(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 [&_.ui-field]:mb-0!">
          <div className="w-36">
            <Input type="date" label="Date" value={issueDate} onChange={(e) => onIssueDateChange(e.target.value)} />
          </div>
          <div className="w-36">
            <Input type="date" label="Due Date" value={dueDate} onChange={(e) => onDueDateChange(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {onOpenSettings && (
          <Button variant="ghost" size="sm" onClick={onOpenSettings}>
            <Settings size={15} aria-hidden="true" />
            Settings
          </Button>
        )}
        <Button variant="primary" size="sm" disabled={saving} onClick={onSave}>
          {saving ? 'Saving…' : 'Save →'}
        </Button>
      </div>
    </div>

    <div className="flex flex-wrap items-center gap-2.5 border-t border-[var(--border)] pt-2.5 [&_.ui-field]:mb-0!">
      <div className="w-32">
        <Select label="Type" value={docType} options={docTypeOptions} onChange={(e) => onDocTypeChange(e.target.value)} />
      </div>
      <div className="w-60 max-w-full">
        <Select label="Dispatch From" value={dispatchFrom} options={dispatchOptions} onChange={(e) => onDispatchChange(e.target.value)} />
      </div>
      <div className="w-52 max-w-full">
        <Select label="Bank" value={bankAccount} options={bankOptions} onChange={(e) => onBankChange(e.target.value)} />
      </div>
    </div>
  </header>
);
