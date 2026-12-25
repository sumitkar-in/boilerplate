import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Modal,
  MoneyInput,
  SearchableSelect,
  useToast,
} from "@boilerplate/ui-common";
import { BranchSelect } from "../../accounting";
import { createPrice } from "../api/customerExtras";

type Option = { value: string; label: string };
type Props = {
  items: Option[];
  /** Customers and groups; the value says which: "c:<id>" or "g:<id>". */
  buyers: Option[];
  currency: string;
  onClose: () => void;
  onSaved: () => unknown;
};

export function PriceModal(p: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [itemId, setItemId] = useState("");
  const [buyer, setBuyer] = useState("");
  const [branchId, setBranchId] = useState("");
  const [priceMinor, setPrice] = useState("0");
  const [validFrom, setFrom] = useState(() =>
    new Date().toLocaleDateString("en-CA"),
  );

  async function save() {
    const [kind, id] = buyer.split(":");
    try {
      await createPrice({
        itemId,
        priceMinor,
        validFrom,
        ...(id ? (kind === "c" ? { partyId: id } : { groupId: id }) : {}),
        ...(branchId ? { branchId } : {}),
      });
      p.onSaved();
      p.onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("retail.failed"), "error");
    }
  }

  return (
    <Modal
      isOpen
      onClose={p.onClose}
      title={t("retail.prices.add")}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={p.onClose}>
            {t("retail.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={!itemId || !(buyer || branchId) || !validFrom}
            onClick={() => void save()}
          >
            {t("retail.save")}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-2">
        <SearchableSelect
          label={t("retail.prices.item")}
          value={itemId}
          options={p.items}
          onValueChange={setItemId}
        />
        <SearchableSelect
          label={t("retail.prices.buyer")}
          value={buyer}
          options={p.buyers}
          onValueChange={setBuyer}
        />
        <BranchSelect value={branchId} onChange={setBranchId} />
        <MoneyInput
          label={t("retail.prices.price")}
          currency={p.currency}
          value={priceMinor}
          onChange={setPrice}
        />
        <Input
          type="date"
          label={t("retail.prices.from")}
          value={validFrom}
          onChange={(e) => setFrom(e.target.value)}
        />
      </div>
    </Modal>
  );
}
