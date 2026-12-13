import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '../Button';
import { MoneyDisplay, MoneyInput } from '../Money';

export interface InvoiceLineItem {
  id: string;
  description: string;
  hsnSac?: string;
  quantity: string;
  unitPriceMinor: string;
  taxRateBps: number;
}

export interface InvoiceLineItemsEditorProps {
  items: InvoiceLineItem[];
  currency?: string;
  readOnly?: boolean;
  onChange: (items: InvoiceLineItem[]) => void;
  addLabel?: string;
}

function computeLineTotalMinor(item: InvoiceLineItem): string {
  const qty = Number(item.quantity || '0');
  const unit = BigInt(item.unitPriceMinor || '0');
  if (!Number.isFinite(qty) || qty <= 0) return '0';
  const base = BigInt(Math.round(Number(unit) * qty));
  const tax = (base * BigInt(item.taxRateBps)) / 10000n;
  return String(base + tax);
}

export const InvoiceLineItemsEditor: React.FC<InvoiceLineItemsEditorProps> = ({
  items,
  currency = 'INR',
  readOnly = false,
  onChange,
  addLabel = 'Add line item',
}) => {
  const update = (id: string, patch: Partial<InvoiceLineItem>) =>
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  const addLine = () =>
    onChange([
      ...items,
      {
        id: `line-${Date.now()}`,
        description: '',
        hsnSac: '',
        quantity: '1',
        unitPriceMinor: '0',
        taxRateBps: 1800,
      },
    ]);

  const removeLine = (id: string) =>
    onChange(items.filter((item) => item.id !== id));

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text-muted)] text-xs">
              <th className="text-start px-3 py-2 font-semibold">Description</th>
              <th className="text-start px-3 py-2 font-semibold w-32">HSN/SAC</th>
              <th className="text-end px-3 py-2 font-semibold w-24">Qty</th>
              <th className="text-end px-3 py-2 font-semibold w-44">Unit Price</th>
              <th className="text-end px-3 py-2 font-semibold w-24">Tax %</th>
              <th className="text-end px-3 py-2 font-semibold w-36 whitespace-nowrap">Line Total</th>
              {!readOnly && <th className="w-12 px-2 py-2" aria-label="Actions" />}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b border-[var(--border)] last:border-b-0">
                <td className="px-2 py-2 align-middle">
                  <input
                    aria-label="Item description"
                    value={item.description}
                    disabled={readOnly}
                    onChange={(e) => update(item.id, { description: e.target.value })}
                    placeholder="Service or product"
                  />
                </td>
                <td className="px-2 py-2 align-middle">
                  <input
                    aria-label="HSN or SAC code"
                    value={item.hsnSac ?? ''}
                    disabled={readOnly}
                    onChange={(e) => update(item.id, { hsnSac: e.target.value })}
                    placeholder="998314"
                  />
                </td>
                <td className="px-2 py-2 align-middle">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    aria-label="Quantity"
                    value={item.quantity}
                    disabled={readOnly}
                    onChange={(e) => update(item.id, { quantity: e.target.value })}
                    className="text-end"
                  />
                </td>
                <td className="px-2 py-2 align-middle [&_.ui-field]:mb-0!">
                  <MoneyInput
                    value={item.unitPriceMinor}
                    currency={currency}
                    disabled={readOnly}
                    onChange={(val) => update(item.id, { unitPriceMinor: val })}
                  />
                </td>
                <td className="px-2 py-2 align-middle">
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    aria-label="Tax percentage"
                    value={item.taxRateBps / 100}
                    disabled={readOnly}
                    onChange={(e) =>
                      update(item.id, {
                        taxRateBps: Math.round(Number(e.target.value || 0) * 100),
                      })
                    }
                    className="text-end"
                  />
                </td>
                <td className="px-3 py-2 text-end font-medium align-middle whitespace-nowrap">
                  <MoneyDisplay minorUnits={computeLineTotalMinor(item)} currency={currency} />
                </td>
                {!readOnly && (
                  <td className="px-2 py-2 text-center align-middle">
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Remove line item"
                      onClick={() => removeLine(item.id)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!readOnly && (
        <div>
          <Button size="sm" variant="outline" onClick={addLine}>
            <Plus size={14} aria-hidden="true" />
            {addLabel}
          </Button>
        </div>
      )}
    </div>
  );
};
