import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Input, Modal, Select, useAsyncData } from "@boilerplate/ui-common";
import { DISPOSAL_METHODS, type DisposalMethod } from "@boilerplate/contracts";
import { allLedgers, disposeAsset, type Asset } from "../api/assets";
import { DisposalTaxFields, type DisposalTax } from "./DisposalTaxFields";
import { today } from "./money";
import { ModalFooter } from "./ModalFooter";
import { useAct } from "./useAct";

/** Retires an asset: depreciation to the day is added, then the gain or loss is booked. */
export function DisposeModal(p: {
  asset: Asset;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { data: ledgers } = useAsyncData(allLedgers, t("assets.loadFailed"));
  const [method, setMethod] = useState<DisposalMethod>("sale");
  const [date, setDate] = useState(today());
  const [proceeds, setProceeds] = useState("");
  const [ledger, setLedger] = useState("");
  const [tax, setTax] = useState<DisposalTax>({
    taxCodeId: "",
    partyId: "",
    hsnCode: "",
  });
  const [key] = useState(() => `dispose-${crypto.randomUUID()}`);
  const { saving, act } = useAct(p.onDone, p.onClose);
  const none = { value: "", label: t("assets.none") };
  return (
    <Modal
      isOpen
      onClose={p.onClose}
      title={t("assets.register.dispose", { no: p.asset.assetNo })}
      footer={
        <ModalFooter
          onClose={p.onClose}
          disabled={saving}
          onGo={() =>
            void act(
              () =>
                disposeAsset(p.asset.id, {
                  method,
                  disposedOn: date,
                  proceedsMinor: proceeds.trim() || undefined,
                  proceedsLedgerId: ledger || undefined,
                  taxCodeId: tax.taxCodeId || undefined,
                  partyId: tax.partyId || undefined,
                  hsnCode: tax.hsnCode.trim() || undefined,
                  idempotencyKey: key,
                }),
              t("assets.register.disposed"),
            )
          }
          label={t("assets.register.disposeAction")}
        />
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Select
          label={t("assets.register.method")}
          value={method}
          options={DISPOSAL_METHODS.map((m) => ({
            value: m,
            label: t(`assets.register.methods.${m}`),
          }))}
          onChange={(e) => setMethod(e.target.value as DisposalMethod)}
        />
        <Input
          label={t("assets.register.disposedOn")}
          value={date}
          placeholder="YYYY-MM-DD"
          onChange={(e) => setDate(e.target.value)}
        />
        <Input
          label={t("assets.register.proceeds")}
          value={proceeds}
          inputMode="numeric"
          placeholder={t("assets.minorHint")}
          onChange={(e) => setProceeds(e.target.value)}
        />
        <Select
          label={t("assets.register.proceedsLedger")}
          value={ledger}
          options={[
            none,
            ...(ledgers ?? []).map((l) => ({
              value: l.id,
              label: `${l.code} ${l.name}`,
            })),
          ]}
          onChange={(e) => setLedger(e.target.value)}
        />
        {proceeds.trim() && <DisposalTaxFields value={tax} onChange={setTax} />}
      </div>
    </Modal>
  );
}
