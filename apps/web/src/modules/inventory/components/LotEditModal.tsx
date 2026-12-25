import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Modal,
  MoneyInput,
  useToast,
} from "@boilerplate/ui-common";
import { updateLot, type LotRow } from "../api/lots";

/** The sale price of a lot, and the second IMEI of a phone received without it. */
export function LotEditModal({
  lot,
  currency,
  onClose,
  onDone,
}: {
  lot: LotRow;
  currency: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [salePriceMinor, setSalePriceMinor] = useState(
    lot.salePriceMinor ?? "",
  );
  const [imei2, setImei2] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      await updateLot(lot.id, {
        salePriceMinor: salePriceMinor || null,
        ...(imei2.trim() ? { imei2: imei2.trim() } : {}),
      });
      showToast(t("inventory.saved"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("inventory.loadFailed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`${lot.lotNo} · ${lot.item}`}
      maxWidth="460px"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("inventory.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={saving}
            onClick={() => void save()}
          >
            {t("inventory.save")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 [&_.ui-field]:mb-0">
        <MoneyInput
          label={t("inventory.items.salePrice")}
          value={salePriceMinor}
          currency={currency}
          onChange={setSalePriceMinor}
        />
        {lot.tracking === "imei" && !lot.imei2 && (
          <Input
            label={t("lots.number.imei2")}
            value={imei2}
            onChange={(e) => setImei2(e.target.value)}
          />
        )}
      </div>
    </Modal>
  );
}
