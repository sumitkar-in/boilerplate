import { useState } from "react";
import { Pause, Play, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { openPdf } from "../../../core/pdf";
import {
  categoryRefs,
  customerRefs,
  itemRefs,
  taxCodeRefs,
  warehouseRefs,
} from "../api/refs";
import { getSettings, listModes } from "../api/retail";
import { addToCart, type CartLine } from "../components/counter/cart";
import { CartTable } from "../components/counter/CartTable";
import { CustomerModal } from "../components/counter/CustomerModal";
import { PaymentPanel } from "../components/counter/PaymentPanel";
import { useCounter } from "../components/counter/useCounter";
import { PosCatalog } from "../components/pos/PosCatalog";
import { useBaseCurrency } from "../components/useBaseCurrency";

type HeldBill = {
  id: string;
  at: string;
  partyId: string;
  inclusive: boolean;
  cart: CartLine[];
};

const HELD_KEY = "retail_pos_held_bills";

function readHeld(): HeldBill[] {
  try {
    const raw = localStorage.getItem(HELD_KEY);
    return raw ? (JSON.parse(raw) as HeldBill[]) : [];
  } catch {
    return [];
  }
}

export function PosPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const currency = useBaseCurrency();
  const { data: items } = useAsyncData(itemRefs, t("retail.failed"));
  const { data: categories } = useAsyncData(categoryRefs, t("retail.failed"));
  const { data: modes } = useAsyncData(listModes, t("retail.failed"));
  const { data: taxCodes } = useAsyncData(taxCodeRefs, t("retail.failed"));
  const { data: warehouses } = useAsyncData(warehouseRefs, t("retail.failed"));
  const { data: customers, reload: reloadCustomers } = useAsyncData(
    customerRefs,
    t("retail.failed"),
  );
  const { data: settings } = useAsyncData(getSettings, t("retail.failed"));

  const [selectedWarehouseId, setSelectedWarehouseId] = useState("");
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [held, setHeld] = useState<HeldBill[]>(readHeld);

  const activeWarehouseId =
    selectedWarehouseId ||
    settings?.defaultWarehouseId ||
    warehouses?.[0]?.id ||
    "";

  const counter = useCounter(
    (bill) =>
      void openPdf(`/retail/bills/${bill.id}/pdf`).catch(() => undefined),
    activeWarehouseId,
  );

  function saveHeld(next: HeldBill[]) {
    setHeld(next);
    try {
      localStorage.setItem(HELD_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }

  function holdCurrent() {
    if (counter.cart.length === 0) return;
    const entry: HeldBill = {
      id: crypto.randomUUID(),
      at: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      partyId: counter.partyId,
      inclusive: counter.inclusive,
      cart: counter.cart,
    };
    saveHeld([entry, ...held]);
    counter.setCart([]);
    counter.setPartyId("");
    counter.setPaid({});
    showToast(t("retail.pos.billHeld"), "info");
  }

  function resumeHeld(bill: HeldBill) {
    counter.setCart(bill.cart);
    counter.setPartyId(bill.partyId);
    counter.setInclusive(bill.inclusive);
    counter.setPaid({});
    saveHeld(held.filter((h) => h.id !== bill.id));
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_26rem]">
      <section
        className="flex flex-col gap-3"
        aria-label={t("retail.tabs.pos")}
      >
        <PosCatalog
          items={items ?? []}
          categories={categories ?? []}
          taxCodes={taxCodes ?? []}
          currency={currency}
          onPick={(item) => {
            if (counter.cart.length === 0 && item.priceIncludesTax) {
              counter.setInclusive(true);
            }
            counter.setCart(addToCart(counter.cart, item));
          }}
        />
      </section>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={counter.cart.length === 0}
              onClick={holdCurrent}
            >
              <Pause size={14} className="mr-1" />
              {t("retail.pos.holdBill")}
            </Button>
            {counter.cart.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  counter.setCart([]);
                  counter.setPaid({});
                }}
              >
                <Trash2 size={14} className="mr-1" />
                {t("retail.pos.clearCart")}
              </Button>
            )}
          </div>
          {held.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {held.slice(0, 3).map((h) => (
                <Button
                  key={h.id}
                  size="sm"
                  variant="secondary"
                  onClick={() => resumeHeld(h)}
                >
                  <Play size={12} className="mr-1" />
                  {h.at} ({h.cart.length})
                </Button>
              ))}
            </div>
          )}
        </div>

        <CartTable
          cart={counter.cart}
          currency={currency}
          warehouseId={activeWarehouseId}
          taxCodes={taxCodes ?? []}
          taxLines={counter.preview?.taxLines}
          onChange={counter.setCart}
        />

        <PaymentPanel
          currency={currency}
          preview={counter.preview}
          modes={modes ?? []}
          warehouses={warehouses ?? []}
          warehouseId={activeWarehouseId}
          customers={customers ?? []}
          partyId={counter.partyId}
          paid={counter.paid}
          balance={counter.balance}
          inclusive={counter.inclusive}
          canPost={counter.canPost && Boolean(activeWarehouseId)}
          saving={counter.saving}
          onWarehouse={setSelectedWarehouseId}
          onCustomer={counter.setPartyId}
          onAddCustomer={() => setAddingCustomer(true)}
          onInclusive={counter.setInclusive}
          onPaid={counter.setPaid}
          onPost={() => void counter.post()}
        />
      </div>

      <CustomerModal
        open={addingCustomer}
        onClose={() => setAddingCustomer(false)}
        onCreated={(c) => {
          counter.setPartyId(c.id);
          void reloadCustomers();
        }}
      />
    </div>
  );
}
