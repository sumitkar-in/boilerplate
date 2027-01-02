import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { printReceipt } from "../printing/printer";
import { BranchSelect } from "../../accounting";
import { CustomerChoices } from "../components/counter/CustomerChoices";
import { BillOptions } from "../components/counter/BillOptions";
import { CartTable } from "../components/counter/CartTable";
import { DiscountGate } from "../components/counter/DiscountGate";
import { CustomerModal } from "../components/counter/CustomerModal";
import { useAddItem } from "../components/counter/useAddItem";
import { ItemPicker } from "../components/counter/ItemPicker";
import { PaymentPanel } from "../components/counter/PaymentPanel";
import { useCounter } from "../components/counter/useCounter";
import { customerRefs, taxCodeRefs, warehouseRefs } from "../api/refs";
import { getSettings, listModes } from "../api/retail";
import { useBaseCurrency } from "../components/useBaseCurrency";

/** The billing portal: pick items, set prices, take payment, and print the receipt from the backend PDF engine. */
export function CounterPage() {
  const { t } = useTranslation();
  const currency = useBaseCurrency();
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
  const [branchId, setBranchId] = useState("");
  const activeWarehouseId =
    selectedWarehouseId ||
    settings?.defaultWarehouseId ||
    warehouses?.[0]?.id ||
    "";
  const counter = useCounter(
    (bill) => void printReceipt(bill.id, true),
    activeWarehouseId,
    branchId,
  );
  const { add, addCode } = useAddItem(counter, activeWarehouseId);
  return (
    <div className="grid max-md:grid-cols-1 gap-4 lg:grid-cols-[1fr_22rem]">
      <section
        className="flex flex-col gap-3"
        aria-label={t("retail.counter.title")}
      >
        <ItemPicker onPick={add} onCode={addCode} />
        <CartTable
          cart={counter.cart}
          currency={currency}
          warehouseId={activeWarehouseId}
          taxCodes={taxCodes ?? []}
          preview={counter.preview}
          onChange={counter.setCart}
        />
      </section>
      <div className="flex flex-col gap-3">
        <BranchSelect value={branchId} onChange={setBranchId} />
        <BillOptions counter={counter} currency={currency} />
        <CustomerChoices counter={counter} currency={currency} />
        <DiscountGate counter={counter} />
        <PaymentPanel
          branchId={branchId}
          currency={currency}
          preview={counter.preview}
          modes={modes ?? []}
          warehouses={warehouses ?? []}
          warehouseId={activeWarehouseId}
          customers={customers ?? []}
          partyId={counter.partyId}
          paid={counter.paid}
          references={counter.references}
          onReferences={counter.setReferences}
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
          fields={counter.extras.customFields}
          onFields={(customFields) =>
            counter.setExtras((e) => ({ ...e, customFields }))
          }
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
