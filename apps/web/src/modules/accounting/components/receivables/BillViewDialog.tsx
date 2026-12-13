import { Printer } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Modal,
  PrintableBillView,
  useToast,
} from "@boilerplate/ui-common";
import { openPdf } from "../../../../core/pdf";
import type { Bill } from "../../api/receivables";
import { BillAllocations } from "./BillAllocations";

type Props = {
  bill: Bill;
  canUndo: boolean;
  onChanged: () => void;
  onClose: () => void;
};

const TONE = { open: "info", settled: "success", reversed: "neutral" } as const;

/** Printable bill view modal: party, dates, voucher number, and settled/outstanding breakdown. */
export function BillViewDialog({ bill, canUndo, onChanged, onClose }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const print = () =>
    openPdf(`/accounting/bills/${bill.id}/pdf`).catch((e: unknown) =>
      showToast(
        e instanceof Error ? e.message : t("accounting.bills.printFailed"),
        "error",
      ),
    );

  return (
    <Modal
      isOpen
      onClose={onClose}
      maxWidth="680px"
      title={t("accounting.bills.viewTitle", { billNo: bill.billNo })}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t("accounting.receivables.cancel")}
          </Button>
          <Button variant="primary" onClick={() => void print()}>
            <Printer size={14} aria-hidden="true" />
            {t("accounting.bills.print", { defaultValue: "Print" })}
          </Button>
        </>
      }
    >
      <PrintableBillView
        billNo={bill.billNo}
        partyCode={bill.partyCode}
        partyName={bill.partyName}
        directionLabel={t(`accounting.bills.${bill.direction}`)}
        voucherNumber={bill.voucherNumber}
        billDate={bill.billDate}
        dueDate={bill.dueDate}
        currency={bill.currency}
        amountMinor={bill.amountMinor}
        allocatedMinor={bill.allocatedMinor}
        outstandingMinor={bill.outstandingMinor}
        statusLabel={t(`accounting.bills.statuses.${bill.status}`)}
        statusTone={TONE[bill.status]}
        labels={{
          party: t("accounting.receivables.party"),
          direction: t("accounting.bills.direction"),
          voucher: t("accounting.bills.voucher"),
          billDate: t("accounting.bills.billDate"),
          dueDate: t("accounting.bills.dueDate"),
          amount: t("accounting.bills.amount"),
          allocated: t("accounting.bills.allocated"),
          outstanding: t("accounting.bills.outstanding"),
        }}
      />
      <BillAllocations bill={bill} canUndo={canUndo} onChanged={onChanged} />
    </Modal>
  );
}
