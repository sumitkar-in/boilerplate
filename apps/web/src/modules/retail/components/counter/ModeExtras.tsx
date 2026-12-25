import { useState } from "react";
import { QrCode } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, Input } from "@boilerplate/ui-common";
import type { PaymentMode } from "../../api/retail";
import { UpiQrModal } from "../UpiQrModal";

type Props = {
  branchId?: string;
  mode: PaymentMode;
  amountMinor: string;
  /** What the cashier has put against this mode. */
  paidMinor: string;
  reference: string;
  onReference: (reference: string) => void;
  onReceived: (amountMinor: string, reference: string) => void;
};

/** The QR button of a UPI mode, and the transaction reference of anything but cash. */
export function ModeExtras(p: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const paid = BigInt(p.paidMinor || "0") > 0n;
  return (
    <>
      {p.mode.kind === "upi" && p.mode.upiVpa && (
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <QrCode size={14} aria-hidden="true" />
          {t("retail.pay.showQr")}
        </Button>
      )}
      {p.mode.kind !== "cash" && paid && (
        <Input
          label={t("retail.pay.reference")}
          value={p.reference}
          maxLength={64}
          onChange={(e) => p.onReference(e.target.value)}
        />
      )}
      {open && (
        <UpiQrModal
          modeId={p.mode.id}
          branchId={p.branchId}
          amountMinor={p.amountMinor}
          onClose={() => setOpen(false)}
          onReceived={(reference) => {
            p.onReceived(p.amountMinor, reference);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
