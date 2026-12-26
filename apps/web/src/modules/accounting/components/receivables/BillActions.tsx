import { useTranslation } from "react-i18next";
import { Button } from "@boilerplate/ui-common";
import type { Bill } from "../../api/receivables";

type Props = {
  bill: Bill;
  canAllocate: boolean;
  onView: (bill: Bill) => void;
  onAllocate: (bill: Bill) => void;
  onSettle: (bill: Bill) => void;
  onWriteOff: (bill: Bill) => void;
};

/** Row actions of a bill: everyone can view it; allocating needs the configure role and an open bill. */
export function BillActions({
  bill,
  canAllocate,
  onView,
  onAllocate,
  onSettle,
  onWriteOff,
}: Props) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
      <Button size="sm" variant="ghost" onClick={() => onView(bill)}>
        {t("accounting.bills.view")}
      </Button>
      {canAllocate && bill.status === "open" && (
        <Button size="sm" variant="outline" onClick={() => onSettle(bill)}>
          {t(`accounting.bills.settle.action.${bill.direction}`)}
        </Button>
      )}
      {canAllocate && bill.status === "open" && (
        <Button size="sm" variant="outline" onClick={() => onAllocate(bill)}>
          {t("accounting.bills.allocate")}
        </Button>
      )}
      {canAllocate &&
        bill.status === "open" &&
        bill.direction === "receivable" && (
          <Button size="sm" variant="ghost" onClick={() => onWriteOff(bill)}>
            {t("accounting.bills.writeOff.action")}
          </Button>
        )}
    </span>
  );
}
