import React from 'react';
import { QrCode } from 'lucide-react';
import { Button } from '../Button';
import { Card } from '../FeedbackContainers';
import { Input } from '../FormControls';
import { MoneyDisplay } from '../Money';
import { StatusPill, type StatusTone } from '../StatusIndicators';

export type AssetLifecycle = 'in_stock' | 'assigned' | 'maintenance' | 'disposed' | 'lost';

const LIFECYCLE_TONE: Record<AssetLifecycle, StatusTone> = {
  in_stock: 'info',
  assigned: 'success',
  maintenance: 'warning',
  disposed: 'neutral',
  lost: 'danger',
};

export interface AssetCardProps {
  assetTag: string;
  name: string;
  category?: string;
  lifecycle: AssetLifecycle;
  custodian?: string;
  location?: string;
  bookValueMinor?: string;
  currency?: string;
  onSelect?: () => void;
}

export const AssetCard: React.FC<AssetCardProps> = ({
  assetTag,
  name,
  category,
  lifecycle,
  custodian,
  location,
  bookValueMinor,
  currency = 'INR',
  onSelect,
}) => (
  <Card
    title={name}
    subtitle={category ? `${assetTag} · ${category}` : assetTag}
    actions={<StatusPill label={lifecycle.replace('_', ' ')} tone={LIFECYCLE_TONE[lifecycle]} />}
  >
    <div
      role={onSelect ? 'button' : undefined}
      tabIndex={onSelect ? 0 : undefined}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (onSelect && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onSelect();
        }
      }}
      className="flex flex-col gap-1 text-xs text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] rounded"
    >
      {custodian && <span>Custodian: {custodian}</span>}
      {location && <span>Location: {location}</span>}
      {bookValueMinor && (
        <span className="text-[var(--text)] font-medium pt-1">
          Book value: <MoneyDisplay minorUnits={bookValueMinor} currency={currency} />
        </span>
      )}
    </div>
  </Card>
);

export interface DepreciationRow {
  period: string;
  depreciationMinor: string;
  closingMinor: string;
}

export const AssetDepreciationSchedule: React.FC<{
  rows: DepreciationRow[];
  currency?: string;
}> = ({ rows, currency = 'INR' }) => (
  <Card title="Depreciation schedule">
    <table className="w-full text-xs border-collapse">
      <thead>
        <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
          <th className="py-2 px-2 text-start">Period</th>
          <th className="py-2 px-2 text-end">Depreciation</th>
          <th className="py-2 px-2 text-end">Closing value</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.period} className="border-b border-[var(--border)]">
            <td className="py-2 px-2">{r.period}</td>
            <td className="py-2 px-2 text-end"><MoneyDisplay minorUnits={r.depreciationMinor} currency={currency} /></td>
            <td className="py-2 px-2 text-end font-medium"><MoneyDisplay minorUnits={r.closingMinor} currency={currency} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  </Card>
);

export const ScanView: React.FC<{ onScan: (code: string) => void }> = ({ onScan }) => {
  const [code, setCode] = React.useState('');
  return (
    <Card title="Scan asset tag">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim()) {
            onScan(code.trim());
            setCode('');
          }
        }}
      >
        <div className="flex-1 min-w-[180px] [&_.ui-field]:mb-0">
          <Input
            label="Barcode / QR"
            value={code}
            placeholder="Scan or enter tag..."
            onChange={(e) => setCode(e.target.value)}
          />
        </div>
        <Button type="submit" icon={<QrCode className="w-4 h-4" />}>
          Lookup
        </Button>
      </form>
    </Card>
  );
};
