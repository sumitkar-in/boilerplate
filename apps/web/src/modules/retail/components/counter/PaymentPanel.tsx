import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Button,
  MoneyDisplay,
  MoneyInput,
  SearchableSelect,
  Switch,
} from "@boilerplate/ui-common";
import type { Ref } from "../../api/refs";
import type { BillPreview, PaymentMode } from "../../api/retail";
import { BillFieldInputs } from "./BillFieldInputs";
import { ModeExtras } from "./ModeExtras";

type Props = {
  branchId?: string;
  currency: string;
  preview: BillPreview | null;
  modes: PaymentMode[];
  warehouses: Ref[];
  warehouseId: string;
  customers: Ref[];
  partyId: string;
  paid: Record<string, string>;
  references: Record<string, string>;
  onReferences: (references: Record<string, string>) => void;
  balance: bigint;
  inclusive: boolean;
  canPost: boolean;
  saving: boolean;
  onWarehouse: (id: string) => void;
  onCustomer: (id: string) => void;
  onAddCustomer: () => void;
  onInclusive: (v: boolean) => void;
  onPaid: (paid: Record<string, string>) => void;
  onPost: () => void;
  fields: Record<string, string>;
  onFields: (values: Record<string, string>) => void;
};

/** Totals from the server, the payment per mode and the Pay button; the bill is paid in full at the counter. */
export function PaymentPanel(p: Props) {
  const { t } = useTranslation();
  const total = p.preview?.totalMinor ?? "0";
  const row = (label: string, minor: string, strong = false) => (
    <div
      className={`flex justify-between ${strong ? "text-lg font-semibold" : ""}`}
    >
      <span>{label}</span>
      <MoneyDisplay minorUnits={minor} currency={p.currency} />
    </div>
  );
  return (
    <aside className="flex flex-col gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 [&_.ui-field]:mb-0!">
      <SearchableSelect
        label={t("retail.settings.warehouse")}
        value={p.warehouseId}
        options={[
          { value: "", label: t("retail.choose") },
          ...p.warehouses.map((w) => ({ value: w.id, label: w.name })),
        ]}
        onValueChange={p.onWarehouse}
      />
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <SearchableSelect
            label={t("retail.counter.customer")}
            value={p.partyId}
            options={[
              { value: "", label: t("retail.counter.walkInCustomer") },
              ...p.customers.map((c) => ({
                value: c.id,
                label: c.code ? `${c.name} (${c.code})` : c.name,
              })),
            ]}
            onValueChange={p.onCustomer}
          />
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-[36px] shrink-0"
          aria-label={t("retail.counter.addCustomer")}
          onClick={p.onAddCustomer}
        >
          <Plus size={14} />
        </Button>
      </div>
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
        <span className="text-sm text-[var(--text)]">
          {t("retail.counter.inclusive")}
        </span>
        <Switch
          checked={p.inclusive}
          onChange={p.onInclusive}
          ariaLabel={t("retail.counter.inclusive")}
        />
      </div>
      {p.preview && "offline" in p.preview && (
        <p role="status" className="text-xs">
          {t("retail.offline.note")}
        </p>
      )}
      {row(t("retail.subtotal"), p.preview?.subtotalMinor ?? "0")}
      {(p.preview?.taxLines ?? []).length > 0 ? (
        <div className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
          {Object.entries(
            (p.preview?.taxLines ?? []).reduce<
              Record<string, { label: string; rateBp: number; minor: bigint }>
            >((acc, tl) => {
              const key = `${tl.component}:${tl.rateBp}`;
              const prev = acc[key];
              acc[key] = {
                label: tl.label || tl.component,
                rateBp: tl.rateBp,
                minor: (prev?.minor ?? 0n) + BigInt(tl.amountMinor),
              };
              return acc;
            }, {}),
          ).map(([key, g]) => (
            <div key={key} className="flex justify-between">
              <span>
                {g.label} (
                {(g.rateBp / 100).toFixed(g.rateBp % 100 === 0 ? 0 : 2)}%)
              </span>
              <MoneyDisplay
                minorUnits={g.minor.toString()}
                currency={p.currency}
              />
            </div>
          ))}
        </div>
      ) : (
        row(t("retail.tax"), p.preview?.taxMinor ?? "0")
      )}
      {row(t("retail.total"), total, true)}
      <hr className="border-[var(--border)]" />
      {p.modes
        .filter((m) => m.isActive)
        .map((m) => (
          <div key={m.id} className="flex flex-col gap-1">
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <MoneyInput
                  label={m.name}
                  currency={p.currency}
                  value={p.paid[m.id] ?? "0"}
                  onChange={(v) => p.onPaid({ ...p.paid, [m.id]: v })}
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                className="h-[36px] shrink-0"
                disabled={!p.preview}
                onClick={() => p.onPaid({ [m.id]: total })}
              >
                {t("retail.counter.full")}
              </Button>
            </div>
            <ModeExtras
              branchId={p.branchId}
              mode={m}
              amountMinor={
                BigInt(p.paid[m.id] || "0") > 0n
                  ? p.paid[m.id]
                  : p.balance.toString()
              }
              paidMinor={p.paid[m.id] ?? "0"}
              reference={p.references[m.id] ?? ""}
              onReference={(v) =>
                p.onReferences({ ...p.references, [m.id]: v })
              }
              onReceived={(amount, reference) => {
                p.onPaid({ ...p.paid, [m.id]: amount });
                p.onReferences({ ...p.references, [m.id]: reference });
              }}
            />
          </div>
        ))}
      <BillFieldInputs values={p.fields} onChange={p.onFields} />
      {row(t("retail.counter.balance"), p.balance.toString())}
      {p.balance > 0n && !p.partyId && (
        <p className="text-xs text-[var(--text-muted)]">
          {t("retail.counter.customerRequiredForUnpaid")}
        </p>
      )}
      <Button variant="primary" disabled={!p.canPost} onClick={p.onPost}>
        {p.saving
          ? t("retail.counter.posting")
          : p.balance > 0n
            ? t("retail.counter.postUnpaid")
            : t("retail.counter.pay")}
      </Button>
    </aside>
  );
}
