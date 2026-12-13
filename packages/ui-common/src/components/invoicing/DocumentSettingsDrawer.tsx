import React, { useState } from 'react';
import { FileText, Hash, Palette, SlidersHorizontal } from 'lucide-react';
import { Button } from '../Button';
import { Drawer } from '../Drawer';
import { SearchBar } from '../SearchBar';
import { Switch } from '../Switch';

export interface DocumentSettingToggle {
  key: string;
  label: string;
  description: string;
  checked: boolean;
}

export interface DocumentSettingsDrawerProps {
  isOpen: boolean;
  toggles: DocumentSettingToggle[];
  saving?: boolean;
  onClose: () => void;
  onQuickAction?: (action: 'templates' | 'custom-fields' | 'prefixes' | 'notes') => void;
  onToggle: (key: string, checked: boolean) => void;
  onSave: () => void;
}

const CUSTOMIZATION_TABS = ['Display', 'Layout & Fonts', 'Export', 'Branding', 'Customize Labels'] as const;

export const DocumentSettingsDrawer: React.FC<DocumentSettingsDrawerProps> = ({
  isOpen,
  toggles,
  saving = false,
  onClose,
  onQuickAction,
  onToggle,
  onSave,
}) => {
  const [activeTab, setActiveTab] = useState<string>('Display');
  const [search, setSearch] = useState('');

  const filtered = toggles.filter(
    (t) =>
      !search.trim() ||
      t.label.toLowerCase().includes(search.trim().toLowerCase()) ||
      t.description.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const quickActions = [
    { id: 'templates' as const, icon: Palette, title: 'Invoice templates', desc: 'Professional templates for every business need' },
    { id: 'custom-fields' as const, icon: SlidersHorizontal, title: 'Custom fields', desc: 'Add custom fields in PDFs that suit your business' },
    { id: 'prefixes' as const, icon: Hash, title: 'Prefixes / suffixes', desc: 'Customize invoice serial numbers and sequences' },
    { id: 'notes' as const, icon: FileText, title: 'Notes and terms', desc: 'Default footer text, terms, and notes on PDFs' },
  ];

  return (
    <Drawer isOpen={isOpen} onClose={onClose} title="Document settings" width="760px">
      <div className="flex flex-col gap-5 pb-4">
        <div>
          <h3 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-2">
            Quick actions
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {quickActions.map((qa) => {
              const Icon = qa.icon;
              return (
                <button
                  key={qa.id}
                  type="button"
                  onClick={() => onQuickAction?.(qa.id)}
                  className="flex flex-col gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-start hover:border-[var(--accent)] hover:bg-[var(--surface-hover)] transition-colors"
                >
                  <Icon size={16} className="text-[var(--accent)]" aria-hidden="true" />
                  <strong className="text-xs font-semibold text-[var(--text-h)]">{qa.title}</strong>
                  <span className="text-[11px] text-[var(--text-muted)] leading-snug">{qa.desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {CUSTOMIZATION_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                aria-pressed={activeTab === tab}
                onClick={() => setActiveTab(tab)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  activeTab === tab
                    ? 'border-[var(--accent)] bg-[var(--accent-bg)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <div className="w-56 max-w-full">
            <SearchBar value={search} onChange={setSearch} placeholder="Search settings…" ariaLabel="Search settings" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
          {filtered.map((item) => (
            <div key={item.key} className="flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-[var(--text-h)]">{item.label}</div>
                <div className="text-xs text-[var(--text-muted)]">{item.description}</div>
              </div>
              <Switch
                checked={item.checked}
                onChange={(checked) => onToggle(item.key, checked)}
                ariaLabel={item.label}
              />
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={saving} onClick={onSave}>
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </div>
    </Drawer>
  );
};
