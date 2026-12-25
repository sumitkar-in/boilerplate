import { useMemo, useState } from "react";
import { Barcode, Plus, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  MoneyDisplay,
  StatusPill,
} from "@boilerplate/ui-common";
import type { ItemRef, Ref } from "../../api/refs";

type Props = {
  items: ItemRef[];
  categories: Ref[];
  taxCodes: Ref[];
  currency: string;
  onPick: (item: ItemRef) => void;
  onCode: (code: string) => Promise<unknown>;
};

export function PosCatalog({
  items,
  categories,
  taxCodes,
  currency,
  onPick,
  onCode,
}: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");

  const taxMap = useMemo(
    () => new Map(taxCodes.map((tc) => [tc.id, tc.code || tc.name])),
    [taxCodes],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (it.isActive === false) return false;
      if (categoryId && it.categoryId !== categoryId) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        it.sku.toLowerCase().includes(q) ||
        (it.barcode ?? "").toLowerCase().includes(q)
      );
    });
  }, [items, categoryId, query]);

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    const code = query.trim();
    if (e.key !== "Enter" || !code) return;
    e.preventDefault();
    setQuery("");
    // An exact code in the list already loaded works without a connection; the server has the rest.
    const wanted = code.toLowerCase();
    const exact = items.find(
      (it) =>
        it.isActive !== false &&
        (it.sku.toLowerCase() === wanted ||
          (it.barcode ?? "").toLowerCase() === wanted),
    );
    if (exact) onPick(exact);
    else if (filtered.length === 1) onPick(filtered[0]);
    else void onCode(code);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative flex items-center gap-2 [&_.ui-field]:mb-0! [&_.ui-field]:flex-1">
        <Input
          placeholder={t("retail.pos.scanOrSearch")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          aria-label={t("retail.pos.scanOrSearch")}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]">
          {query ? <Search size={16} /> : <Barcode size={16} />}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <Button
          size="sm"
          variant={categoryId === "" ? "primary" : "outline"}
          onClick={() => setCategoryId("")}
        >
          {t("retail.pos.allCategories")}
        </Button>
        {categories.map((c) => (
          <Button
            key={c.id}
            size="sm"
            variant={categoryId === c.id ? "primary" : "outline"}
            onClick={() => setCategoryId(c.id)}
          >
            {c.name}
          </Button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-md border border-dashed border-[var(--border)] p-8 text-center text-sm text-[var(--text-muted)]">
          {t("retail.pos.noMatchingItems")}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
          {filtered.map((item) => {
            const taxLabel = item.taxCodeId
              ? taxMap.get(item.taxCodeId)
              : undefined;
            const tracked = item.tracking && item.tracking !== "none";
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onPick(item)}
                className="group flex flex-col justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] p-3 text-left transition hover:border-[var(--accent)] hover:bg-[var(--surface-soft)] active:scale-[0.99]"
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="line-clamp-2 text-sm font-medium text-[var(--text-h)]">
                      {item.name}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                      {item.sku}
                    </div>
                  </div>
                  <span
                    aria-hidden="true"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text-muted)] transition group-hover:border-[var(--accent)] group-hover:bg-[var(--accent)] group-hover:text-white"
                  >
                    <Plus size={14} strokeWidth={2.5} />
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 pt-1">
                  <span className="text-sm font-semibold text-[var(--text-h)]">
                    <MoneyDisplay
                      minorUnits={item.salePriceMinor ?? "0"}
                      currency={currency}
                    />
                  </span>
                  <div className="flex items-center gap-1">
                    {taxLabel && (
                      <StatusPill label={taxLabel} tone="neutral" dot={false} />
                    )}
                    {tracked && (
                      <StatusPill
                        label={item.tracking!}
                        tone="info"
                        dot={false}
                      />
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
