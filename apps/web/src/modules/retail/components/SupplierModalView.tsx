import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  Modal,
  MoneyDisplay,
  useAsyncData,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import {
  supplierBills,
  supplierPayments,
  supplierStanding,
  type Due,
  type Payment,
  type Supplier,
} from "../api/suppliers";
import { moneyColumn, textColumn } from "./billColumns";
import { CustomerHistory } from "./CustomerHistory";
import { dueColumns } from "./dueColumns";

type Props = { supplier: Supplier; currency: string; onClose: () => void };

/** What is owed to one supplier: the balance, the unpaid bills and the payments made. */
export function SupplierModalView({ supplier, currency, onClose }: Props) {
  const { t } = useTranslation();
  const load = useCallback(() => supplierStanding(supplier.id), [supplier.id]);
  const { data } = useAsyncData(load, t("retail.failed"));
  const bills = useCallback(
    (q: ServerTableQuery) => supplierBills(supplier.id, q),
    [supplier.id],
  );
  const payments = useCallback(
    (q: ServerTableQuery) => supplierPayments(supplier.id, q),
    [supplier.id],
  );
  const billColumns = useMemo(() => dueColumns(t), [t]);
  const paymentColumns = useMemo(
    () => [
      textColumn<Payment>("number", t("retail.number"), (r) => r.number),
      textColumn<Payment>("date", t("retail.date"), (r) => r.voucherDate),
      moneyColumn<Payment>(
        "amount",
        t("retail.total"),
        (r) => r.amountMinor,
        (r) => r.currency,
      ),
    ],
    [t],
  );
  return (
    <Modal isOpen onClose={onClose} title={supplier.name}>
      <div className="flex flex-col gap-4">
        {data && (
          <p className="text-sm">
            {t("retail.suppliers.owed")}{" "}
            <MoneyDisplay
              minorUnits={data.outstandingMinor}
              currency={currency}
            />
          </p>
        )}
        <CustomerHistory<Due>
          title={t("retail.suppliers.unpaid")}
          load={bills}
          columns={billColumns}
          rowKey={(r) => r.id}
        />
        <CustomerHistory<Payment>
          title={t("retail.suppliers.payments")}
          load={payments}
          columns={paymentColumns}
          rowKey={(r) => `${r.voucherId}:${r.lineNo}`}
        />
      </div>
    </Modal>
  );
}
