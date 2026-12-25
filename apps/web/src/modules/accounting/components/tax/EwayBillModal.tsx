import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, Modal } from "@boilerplate/ui-common";

type Props = {
  onClose: () => void;
  onSend: (distanceKm: number, vehicleNo?: string) => void;
};

/** What an e-way bill needs beyond the invoice itself. */
export function EwayBillModal({ onClose, onSend }: Props) {
  const { t } = useTranslation();
  const [distance, setDistance] = useState("");
  const [vehicle, setVehicle] = useState("");
  return (
    <Modal isOpen onClose={onClose} title={t("accounting.einvoice.ewaybill")}>
      <div className="flex flex-col gap-3">
        <Input
          type="number"
          min={0}
          label={t("accounting.einvoice.distance")}
          value={distance}
          onChange={(e) => setDistance(e.target.value)}
        />
        <Input
          label={t("accounting.einvoice.vehicle")}
          value={vehicle}
          onChange={(e) => setVehicle(e.target.value.toUpperCase())}
        />
        <Button
          disabled={distance === ""}
          onClick={() => onSend(Number(distance), vehicle || undefined)}
        >
          {t("accounting.einvoice.send")}
        </Button>
      </div>
    </Modal>
  );
}
