import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Modal, type ServerTableQuery } from "@boilerplate/ui-common";
import {
  customerBills,
  customerReceipts,
  type Customer,
  type CustomerBill,
  type Receipt,
} from "../api/customers";
import { moneyColumn, textColumn } from "./billColumns";
import { CustomerHistory } from "./CustomerHistory";
import { CustomerSettings } from "./CustomerSettings";
import { CustomerStanding } from "./CustomerStanding";

type Props = { customer: Customer; currency: string; onClose: () => void };

/** A customer's balance, purchases and payments. */
export function CustomerModalView({ customer, currency, onClose }: Props) {
  const { t } = useTranslation();
  const bills = useCallback(
    (q: ServerTableQuery) => customerBills(customer.id, q),
    [customer.id],
  );
  const receipts = useCallback(
    (q: ServerTableQuery) => customerReceipts(customer.id, q),
    [customer.id],
  );
  const billColumns = useMemo(
    () => [
      textColumn<CustomerBill>("number", t("retail.number"), (r) => r.number),
      textColumn<CustomerBill>("date", t("retail.date"), (r) => r.billDate),
      moneyColumn<CustomerBill>(
        "total",
        t("retail.total"),
        (r) => r.totalMinor,
        (r) => r.currency,
      ),
      moneyColumn<CustomerBill>(
        "paid",
        t("retail.customers.paidAtCounter"),
        (r) => r.paidMinor,
        (r) => r.currency,
      ),
    ],
    [t],
  );
  const receiptColumns = useMemo(
    () => [
      textColumn<Receipt>("number", t("retail.number"), (r) => r.number),
      textColumn<Receipt>("date", t("retail.date"), (r) => r.voucherDate),
      moneyColumn<Receipt>(
        "amount",
        t("retail.total"),
        (r) => r.amountMinor,
        (r) => r.currency,
      ),
      moneyColumn<Receipt>(
        "unapplied",
        t("retail.customers.unapplied"),
        (r) => r.unappliedMinor,
        (r) => r.currency,
      ),
    ],
    [t],
  );
  return (
    <Modal isOpen onClose={onClose} title={customer.name}>
      <div className="flex flex-col gap-4">
        <CustomerStanding partyId={customer.id} currency={currency} />
        <CustomerSettings partyId={customer.id} />
        <CustomerHistory<CustomerBill>
          title={t("retail.customers.purchases")}
          load={bills}
          columns={billColumns}
          rowKey={(r) => r.id}
        />
        <CustomerHistory<Receipt>
          title={t("retail.customers.receipts")}
          load={receipts}
          columns={receiptColumns}
          rowKey={(r) => `${r.voucherId}:${r.lineNo}`}
        />
      </div>
    </Modal>
  );
}
