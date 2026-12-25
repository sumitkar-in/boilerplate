import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { emailBill } from "../api/billing";
import { getBill } from "../api/retail";
import { ShareDialog } from "./ShareDialog";

/** Share one bill, with the buyer's address and number as they stood on it. */
export function BillShare({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const load = useCallback(() => getBill(id), [id]);
  const { data: bill } = useAsyncData(load, t("retail.failed"));
  if (!bill) return null;
  const buyer = bill.invoiceSnapshot?.buyer;
  return (
    <ShareDialog
      title={t("retail.share.title", { number: bill.number })}
      email={buyer?.email ?? undefined}
      phone={buyer?.phone ?? undefined}
      message={t("retail.share.message", {
        number: bill.number,
        date: bill.billDate,
      })}
      send={(to) => emailBill(id, to)}
      pdfPath={`/retail/bills/${id}/invoice`}
      fileName={`invoice-${bill.number}`}
      onClose={onClose}
    />
  );
}
