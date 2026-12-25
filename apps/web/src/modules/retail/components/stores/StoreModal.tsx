import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, Modal, Select, useToast } from "@boilerplate/ui-common";
import { addStore, PROVIDERS, updateStore, type Store } from "../../api/stores";
import { StoreTargets, type Targets } from "./StoreTargets";

type Props = { store?: Store; onClose: () => void; onDone: () => void };

/** A shop's signing secret and where its bills go. The secret is only ever written. */
export function StoreModal({ store, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [provider, setProvider] = useState<Store["provider"]>(
    store?.provider ?? "shopify",
  );
  const [name, setName] = useState(store?.name ?? "");
  const [secret, setSecret] = useState("");
  const [targets, setTargets] = useState<Targets>({
    modeId: store?.modeId ?? "",
    branchId: store?.branchId ?? "",
    warehouseId: store?.warehouseId ?? "",
    shippingItemId: store?.shippingItemId ?? "",
  });
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    const body = {
      name: name.trim(),
      modeId: targets.modeId,
      branchId: targets.branchId || null,
      warehouseId: targets.warehouseId || null,
      shippingItemId: targets.shippingItemId || null,
      ...(secret ? { secret } : {}),
    };
    try {
      await (store
        ? updateStore(store.id, body)
        : addStore({ ...body, provider }));
      onDone();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("retail.failed"), "error");
    } finally {
      setSaving(false);
    }
  }
  const ready = name.trim() && targets.modeId && (store || secret.length >= 16);
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t(store ? "retail.stores.edit" : "retail.stores.add")}
      footer={
        <Button
          variant="primary"
          disabled={!ready || saving}
          onClick={() => void save()}
        >
          {t("retail.save")}
        </Button>
      }
    >
      {!store && (
        <Select
          label={t("retail.stores.platform")}
          value={provider}
          options={PROVIDERS.map((p) => ({
            value: p,
            label: t(`retail.stores.providers.${p}`),
          }))}
          onChange={(e) => setProvider(e.target.value as Store["provider"])}
        />
      )}
      <Input
        label={t("retail.stores.name")}
        value={name}
        maxLength={80}
        onChange={(e) => setName(e.target.value)}
      />
      <Input
        label={t(store ? "retail.stores.newSecret" : "retail.stores.secret")}
        type="password"
        autoComplete="off"
        value={secret}
        maxLength={255}
        onChange={(e) => setSecret(e.target.value)}
      />
      <StoreTargets value={targets} onChange={setTargets} />
    </Modal>
  );
}
