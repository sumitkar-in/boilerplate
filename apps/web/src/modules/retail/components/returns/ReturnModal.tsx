import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Modal,
  Select,
  Switch,
  useAccess,
  useAsyncData,
} from "@boilerplate/ui-common";
import { warehouseRefs } from "../../api/refs";
import type { ReturnKind } from "../../api/returns";
import { TotalsSummary } from "../TotalsSummary";
import { ON_ACCOUNT, RefundFields } from "./RefundFields";
import { ReturnHeader } from "./ReturnHeader";
import { ReturnLines } from "./ReturnLines";
import { useReturn } from "./useReturn";
import { ExchangeSection } from "./ExchangeSection";
import { useExchange } from "./useExchange";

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
  const [swap, setSwap] = useState(false);
  // Taking goods back needs a right a billing member does not have; the server enforces it.
  const { canConfigure } = useAccess();
  const x = useExchange(
    id,
    r.date,
    r.totals?.totalMinor ?? "0",
    r.source?.refundableMinor ?? "0",
  );

  // What to hand back: the return, up to the money still refundable. The server checks it again.
  const total = BigInt(r.totals?.totalMinor ?? "0");
  const cap = BigInt(r.source?.refundableMinor ?? "0");
  const refund = modeId === ON_ACCOUNT ? 0n : total < cap ? total : cap;

  async function post() {
    if (swap) {
      const body = {
        returnDate: r.date,
        reason: r.reason.trim(),
        lines: r.lines,
      };
      if (await x.submit(body, modeId === ON_ACCOUNT ? "" : modeId)) {
        onDone();
        onClose();
      }
      return;
    }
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
            disabled={
              !r.canPost ||
              (sales ? !modeId : !warehouseId) ||
              (swap && !x.ready)
            }
            onClick={() => void post()}
          >
            {t("retail.returns.post")}
          </Button>
        </>
      }
    >
      <ReturnHeader draft={r} />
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
      {sales && canConfigure && (
        <Switch
          checked={swap}
          label={t("retail.returns.exchange")}
          onChange={setSwap}
        />
      )}
      {swap && r.totals && (
        <ExchangeSection
          exchange={x}
          currency={r.totals.currency}
          warehouseId={warehouseId}
          hasParty={Boolean(r.source?.hasParty)}
          modeId={modeId}
          onMode={setModeId}
        />
      )}
      {sales && !swap && r.totals && (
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
