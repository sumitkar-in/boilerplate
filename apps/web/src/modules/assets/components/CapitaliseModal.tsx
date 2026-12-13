import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Input, Modal } from "@boilerplate/ui-common";
import { capitaliseAsset, type Asset } from "../api/assets";
import { ModalFooter } from "./ModalFooter";
import { useAct } from "./useAct";

/** Puts a draft into service from a start date. */
export function CapitaliseModal(p: {
  asset: Asset;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const [date, setDate] = useState(p.asset.purchaseDate);
  const { saving, act } = useAct(p.onDone, p.onClose);
  return (
    <Modal
      isOpen
      onClose={p.onClose}
      title={t("assets.register.capitalise", { no: p.asset.assetNo })}
      footer={
        <ModalFooter
          onClose={p.onClose}
          disabled={saving}
          onGo={() =>
            void act(
              () => capitaliseAsset(p.asset.id, date),
              t("assets.register.capitalised"),
            )
          }
          label={t("assets.register.capitaliseAction")}
        />
      }
    >
      <Input
        label={t("assets.register.startDate")}
        value={date}
        placeholder="YYYY-MM-DD"
        onChange={(e) => setDate(e.target.value)}
      />
    </Modal>
  );
}
