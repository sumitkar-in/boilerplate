import React, { type ReactNode } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { Button } from './Button';

export interface SettingsPanelProps {
  title: string;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  title,
  icon,
  children,
  className = '',
}) => (
  <section className={`tenant-settings-form flex flex-col gap-4 ${className}`.trim()}>
    <h2 className="section-title inline-flex items-center gap-2 text-base font-semibold text-[var(--text-h)] m-0">
      {icon}
      <span>{title}</span>
    </h2>
    {children}
  </section>
);

export interface SettingsSaveBarProps {
  saving: boolean;
  loading?: boolean;
  onReset: () => void;
  onSave: () => void;
  resetLabel?: string;
  saveLabel?: string;
  savingLabel?: string;
  className?: string;
}

export const SettingsSaveBar: React.FC<SettingsSaveBarProps> = ({
  saving,
  loading = false,
  onReset,
  onSave,
  resetLabel = 'Reset',
  saveLabel = 'Save changes',
  savingLabel = 'Saving...',
  className = '',
}) => (
  <div className={`button-row flex flex-wrap items-center gap-2 ${className}`.trim()}>
    <Button variant="ghost" onClick={onReset} disabled={loading || saving}>
      <RotateCcw size={16} aria-hidden="true" />
      {resetLabel}
    </Button>
    <Button variant="primary" onClick={onSave} disabled={loading || saving}>
      <Save size={16} aria-hidden="true" />
      {saving ? savingLabel : saveLabel}
    </Button>
  </div>
);
