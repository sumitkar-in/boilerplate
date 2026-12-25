import { useCallback, useState } from "react";
import { QrCode } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Modal,
  MoneyDisplay,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { billPayments, createLink } from "../api/payments";
import { listModes } from "../api/retail";
import { PaymentLinkRow } from "./PaymentLinkRow";
import { UpiQrModal } from "./UpiQrModal";

type Props = { billId: string; onClose: () => void };

/** Collecting what is left on a credit bill: a provider link, or a UPI QR recorded later as a receipt. */
export function PaymentLinkModal({ billId, onClose }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("retail.failed");
  const load = useCallback(() => billPayments(billId), [billId]);
  const { data, reload } = useAsyncData(load, failed);
  const { data: modes } = useAsyncData(listModes, failed);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState("");
  const due = data?.dueMinor ?? "0";

  async function run(job: () => Promise<unknown>) {
    setBusy(true);
    try {
      await job();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
    await reload();
    setBusy(false);
  }

  return (
    <Modal isOpen onClose={onClose} title={t("retail.pay.collect")}>
      {data && (
        <div className="flex flex-col gap-3">
          <p>
            {t("retail.pay.due")}{" "}
            <MoneyDisplay minorUnits={due} currency={data.currency} />
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              disabled={busy || due === "0"}
              onClick={() => void run(() => createLink(billId))}
            >
              {t("retail.pay.makeLink")}
            </Button>
            {(modes ?? [])
              .filter((m) => m.isActive && m.upiVpa && due !== "0")
              .map((m) => (
                <Button
                  key={m.id}
                  variant="outline"
                  onClick={() => setQr(m.id)}
                >
                  <QrCode size={14} aria-hidden="true" />
                  {m.name}
                </Button>
              ))}
          </div>
          {data.links.map((link) => (
            <PaymentLinkRow
              key={link.id}
              link={link}
              currency={data.currency}
              busy={busy}
              run={run}
            />
          ))}
        </div>
      )}
      {qr && (
        <UpiQrModal
          modeId={qr}
          amountMinor={due}
          branchId={data?.branchId ?? undefined}
          onClose={() => setQr("")}
        />
      )}
    </Modal>
  );
}
