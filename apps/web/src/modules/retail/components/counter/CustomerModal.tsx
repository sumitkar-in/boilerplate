import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, Modal, Select, useToast } from "@boilerplate/ui-common";
import { createCustomer, type Ref } from "../../api/refs";

type Props = {
  open: boolean;
  onClose: () => void;
  onCreated: (customer: Ref) => void;
};

export function CustomerModal({ open, onClose, onCreated }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [taxId, setTaxId] = useState("");
  const [profileType, setProfileType] = useState("individual");
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const created = await createCustomer({
        name: name.trim(),
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        taxId: taxId.trim() || undefined,
        // A GSTIN is a business whatever was picked.
        profileType: taxId.trim() ? "business" : profileType,
      });
      setName("");
      setPhone("");
      setEmail("");
      setTaxId("");
      onCreated(created);
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("retail.failed"), "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={t("retail.counter.addCustomer")}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            {t("retail.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={!name.trim() || saving}
            onClick={() => void save()}
          >
            {t("retail.save")}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3 [&_.ui-field]:mb-0!">
        <Input
          label={t("retail.counter.customerName")}
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Select
          label={t("retail.customers.type")}
          value={profileType}
          options={["individual", "business"].map((value) => ({
            value,
            label: t(`retail.customers.types.${value}`),
          }))}
          onChange={(e) => setProfileType(e.target.value)}
        />
        <Input
          label={t("retail.counter.customerPhone")}
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <Input
          label={t("retail.counter.customerEmail")}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Input
          label={t("retail.counter.customerTaxId")}
          value={taxId}
          onChange={(e) => setTaxId(e.target.value)}
        />
      </div>
    </Modal>
  );
}
