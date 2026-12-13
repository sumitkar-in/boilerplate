import React, { type ReactNode } from 'react';
import { PackagePlus, Plus } from 'lucide-react';
import { Button } from '../Button';
import { Input } from '../FormControls';
import { EmptyState } from '../LoadingEmptyStates';
import { SearchBar } from '../SearchBar';

export interface ProductQuickAddBarProps {
  search: string;
  quantity: string;
  globalDiscountPct: string;
  itemCount: number;
  totalQty: string;
  onSearchChange: (value: string) => void;
  onQuantityChange: (value: string) => void;
  onAddToBill: () => void;
  onNewProduct?: () => void;
  onGlobalDiscountChange: (value: string) => void;
  onAdditionalCharges?: () => void;
  children?: ReactNode;
}

export const ProductQuickAddBar: React.FC<ProductQuickAddBarProps> = ({
  search,
  quantity,
  globalDiscountPct,
  itemCount,
  totalQty,
  onSearchChange,
  onQuantityChange,
  onAddToBill,
  onNewProduct,
  onGlobalDiscountChange,
  onAdditionalCharges,
  children,
}) => (
  <section className="flex flex-col rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--view-header)] px-4 py-2.5">
      <div className="flex items-center gap-3">
        <h2 className="text-sm font-semibold text-[var(--text-h)] m-0">Products &amp; Services</h2>
        {onNewProduct && (
          <Button variant="ghost" size="sm" onClick={onNewProduct}>
            <Plus size={14} aria-hidden="true" />
            Add new Product?
          </Button>
        )}
      </div>
    </div>

    <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] bg-[var(--accent-bg)] px-4 py-2.5 [&_.ui-field]:mb-0!">
      <div className="flex-1 min-w-[220px]">
        <SearchBar
          value={search}
          onChange={onSearchChange}
          placeholder="Search or scan barcode for existing products"
          ariaLabel="Search products"
        />
      </div>
      <div className="w-24">
        <Input
          aria-label="Quantity"
          type="number"
          min={1}
          value={quantity}
          placeholder="Qty"
          onChange={(e) => onQuantityChange(e.target.value)}
        />
      </div>
      <Button variant="primary" size="sm" onClick={onAddToBill}>
        <Plus size={14} aria-hidden="true" />
        Add to Bill
      </Button>
    </div>

    <div className="p-4">
      {itemCount === 0 ? (
        <EmptyState
          icon={<PackagePlus size={28} aria-hidden="true" />}
          title="No products added yet"
          description="Search existing products to add to this list or add a new product to get started."
          action={
            onNewProduct ? (
              <Button variant="primary" size="sm" onClick={onNewProduct}>
                <Plus size={14} aria-hidden="true" />
                Add New Product
              </Button>
            ) : undefined
          }
        />
      ) : (
        children
      )}
    </div>

    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] bg-[var(--surface-soft)] px-4 py-2.5">
      <div className="flex items-center gap-2 [&_.ui-field]:mb-0!">
        <span className="text-xs font-medium text-[var(--text-muted)]">Apply discount (%) to all items:</span>
        <div className="w-20">
          <Input
            aria-label="Apply discount percentage to all items"
            type="number"
            min={0}
            max={100}
            value={globalDiscountPct}
            onChange={(e) => onGlobalDiscountChange(e.target.value)}
          />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-xs text-[var(--text-muted)]">
          Items: <strong className="text-[var(--text-h)]">{itemCount}</strong> · Qty:{' '}
          <strong className="text-[var(--text-h)]">{totalQty}</strong>
        </span>
        {onAdditionalCharges && (
          <Button variant="outline" size="sm" onClick={onAdditionalCharges}>
            <Plus size={14} aria-hidden="true" />
            Additional Charges
          </Button>
        )}
      </div>
    </div>
  </section>
);
