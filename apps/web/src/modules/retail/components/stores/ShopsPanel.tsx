import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { Plus } from "lucide-react";
import { hookUrl, listStores, updateStore, type Store } from "../../api/stores";
import { StoreModal } from "./StoreModal";

/** The connected shops, each with the address it is told to send orders to. */
export function ShopsPanel() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("retail.failed");
  const { data, reload } = useAsyncData(listStores, failed);
  const [editing, setEditing] = useState<{ store?: Store } | null>(null);

  const toggle = async (s: Store) => {
    try {
      await updateStore(s.id, { isActive: !s.isActive });
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  };
  return (
    <section aria-label={t("retail.stores.shops")}>
      <h2>{t("retail.stores.shops")}</h2>
      <p>{t("retail.stores.help")}</p>
      <ul>
        {(data?.rows ?? []).map((s) => (
          <li key={s.id}>
            <strong>{s.name}</strong>{" "}
            {t(`retail.stores.providers.${s.provider}`)}
            {!s.isActive && ` (${t("retail.stores.off")})`}
            <div>
              <code>{hookUrl(data!.path, s.id)}</code>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setEditing({ store: s })}
            >
              {t("retail.stores.edit")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void toggle(s)}>
              {t(s.isActive ? "retail.stores.disable" : "retail.stores.enable")}
            </Button>
          </li>
        ))}
      </ul>
      <Button size="sm" onClick={() => setEditing({})}>
        <Plus size={14} aria-hidden="true" />
        {t("retail.stores.add")}
      </Button>
      {editing && (
        <StoreModal
          store={editing.store}
          onClose={() => setEditing(null)}
          onDone={() => void reload()}
        />
      )}
    </section>
  );
}
