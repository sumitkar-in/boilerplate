import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Modal,
  MoneyDisplay,
  useAsyncData,
} from "@boilerplate/ui-common";
import { upiIntent } from "../api/payments";

type Props = {
  branchId?: string;
  modeId: string;
  amountMinor: string;
  onClose: () => void;
  /** Called when the cashier has seen the money arrive. */
  onReceived?: (reference: string) => void;
};

export function UpiQrModal(p: Props) {
  const { t } = useTranslation();
  const load = useCallback(
    () => upiIntent(p.modeId, p.amountMinor, p.branchId),
    [p.modeId, p.amountMinor, p.branchId],
  );
  const { data, error } = useAsyncData(load, t("retail.failed"));
  const [utr, setUtr] = useState("");
  return (
    <Modal isOpen onClose={p.onClose} title={t("retail.pay.upi")}>
      {error && <p className="text-sm">{error}</p>}
      {data && (
        <div className="flex flex-col items-center gap-3">
          <p className="text-lg font-semibold">
            <MoneyDisplay minorUnits={p.amountMinor} currency="INR" />
          </p>
          <img src={data.qr} alt={t("retail.pay.upi")} width={280} />
          <a className="text-sm underline" href={data.uri}>
            {t("retail.pay.openApp")}
          </a>
          <p className="font-mono text-xs">{data.reference}</p>
          {p.onReceived && (
            <>
              <p className="text-sm">{t("retail.pay.checkFirst")}</p>
              <Input
                label={t("retail.pay.utr")}
                value={utr}
                maxLength={64}
                onChange={(e) => setUtr(e.target.value)}
              />
              <Button
                variant="primary"
                onClick={() => p.onReceived?.(utr.trim() || data.reference)}
              >
                {t("retail.pay.received")}
              </Button>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
