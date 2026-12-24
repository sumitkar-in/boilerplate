import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Modal,
  Select,
  useAsyncData,
} from "@boilerplate/ui-common";
import { warehouseRefs } from "../../api/refs";
import type { ReturnKind } from "../../api/returns";
import { TotalsSummary } from "../TotalsSummary";
import { ON_ACCOUNT, RefundFields } from "./RefundFields";
import { ReturnLines } from "./ReturnLines";
import { useReturn } from "./useReturn";

type Props = {
  kind: ReturnKind;
  id: string;
  onClose: () => void;
  onDone: () => void;
};

/** A sales or purchase return: pick quantities, see the server's totals, post a new document. */
export function ReturnModal({ kind, id, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const r = useReturn(kind, id);
  const { data: houses } = useAsyncData(warehouseRefs, t("retail.failed"));
  const [modeId, setModeId] = useState("");
  const [chosenHouse, setHouse] = useState("");
  const warehouseId = chosenHouse || r.source?.warehouseId || "";
  const sales = kind === "sales";

  // What to hand back: the return, up to the money still refundable. The server checks it again.
  const total = BigInt(r.totals?.totalMinor ?? "0");
  const cap = BigInt(r.source?.refundableMinor ?? "0");
  const refund =
    modeId === ON_ACCOUNT ? 0n : total < cap ? total : cap;

  async function post() {
    const extra = sales
      ? {
          refunds:
            refund > 0n && modeId
              ? [{ modeId, amountMinor: refund.toString() }]
              : [],
        }
      : { warehouseId };
    if (await r.submit(extra)) {
      onDone();
      onClose();
    }
  }
  return (
    <Modal
      isOpen
      onClose={onClose}
      maxWidth="48rem"
      title={t(`retail.returns.title.${kind}`, {
        number: r.source?.number ?? "",
      })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("retail.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={!r.canPost || (sales ? !modeId : !warehouseId)}
            onClick={() => void post()}
          >
            {t("retail.returns.post")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Input
          label={t("retail.returns.date")}
          type="date"
          min={r.source?.date}
          value={r.date}
          onChange={(e) => r.setDate(e.target.value)}
        />
        <Input
          label={t("retail.returns.reason")}
          value={r.reason}
          onChange={(e) => r.setReason(e.target.value)}
        />
      </div>
      {!sales && (
        <Select
          label={t("retail.warehouse")}
          value={warehouseId}
          options={[
            { value: "", label: t("retail.choose") },
            ...(houses ?? []).map((w) => ({ value: w.id, label: w.name })),
          ]}
          onChange={(e) => setHouse(e.target.value)}
        />
      )}
      <ReturnLines
        lines={r.source?.lines ?? []}
        entries={r.entries}
        lotWarehouseId={sales ? undefined : warehouseId}
        onChange={r.setEntries}
      />
      <TotalsSummary totals={r.totals} />
      {sales && r.totals && (
        <RefundFields
          modeId={modeId}
          hasParty={Boolean(r.source?.hasParty)}
          refundMinor={refund.toString()}
          accountMinor={(total - refund).toString()}
          currency={r.totals.currency}
          onMode={setModeId}
        />
      )}
    </Modal>
  );
}
