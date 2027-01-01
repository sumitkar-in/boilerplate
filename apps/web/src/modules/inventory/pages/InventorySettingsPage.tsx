import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { LOT_FIELD_KINDS, type LotFieldKind } from "@boilerplate/contracts";
import {
  Button,
  Card,
  Input,
  SearchableSelect,
  StatusPill,
  Switch,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  createLotField,
  getLotSettings,
  listLotFields,
  setLotSettings,
  updateLotField,
} from "../api/lots";
import { LowStockCard } from "../components/LowStockCard";

export function InventorySettingsPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canConfigure } = useAccess();
  const { data: settings, reload: reloadSettings } = useAsyncData(
    getLotSettings,
    t("inventory.loadFailed"),
  );
  const { data: fields, reload: reloadFields } = useAsyncData(
    listLotFields,
    t("inventory.loadFailed"),
  );
  const [daysDraft, setDaysDraft] = useState<string | null>(null);
  const [savingDays, setSavingDays] = useState(false);

  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<LotFieldKind>("text");
  const [addingField, setAddingField] = useState(false);

  const effectiveDays =
    daysDraft ?? (settings ? String(settings.nearExpiryDays) : "30");

  async function saveDays() {
    const n = Number(effectiveDays);
    if (!Number.isInteger(n) || n < 0 || n > 3650) return;
    setSavingDays(true);
    try {
      await setLotSettings(n);
      setDaysDraft(null);
      showToast(t("inventory.saved"), "success");
      await reloadSettings();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("inventory.loadFailed"),
        "error",
      );
    } finally {
      setSavingDays(false);
    }
  }

  async function addField() {
    if (!code.trim() || !label.trim()) return;
    setAddingField(true);
    try {
      await createLotField({
        code: code
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, "_"),
        label: label.trim(),
        kind,
      });
      setCode("");
      setLabel("");
      showToast(t("inventory.saved"), "success");
      await reloadFields();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("inventory.loadFailed"),
        "error",
      );
    } finally {
      setAddingField(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card title={t("inventory.settings.nearExpiryTitle")}>
        <div className="flex flex-wrap items-end gap-3 [&_.ui-field]:mb-0!">
          <div className="w-full md:w-48">
            <Input
              type="number"
              min={0}
              max={3650}
              label={t("inventory.settings.nearExpiryDays")}
              value={effectiveDays}
              disabled={!canConfigure}
              onChange={(e) => setDaysDraft(e.target.value)}
            />
          </div>
          {canConfigure && (
            <Button
              variant="primary"
              disabled={savingDays}
              onClick={() => void saveDays()}
            >
              {t("inventory.save")}
            </Button>
          )}
        </div>
      </Card>

      <LowStockCard canConfigure={canConfigure} />

      <Card title={t("inventory.settings.lotFieldsTitle")}>
        <div className="flex flex-col gap-3">
          {(fields ?? []).length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">
              {t("inventory.settings.lotFieldsEmpty")}
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {(fields ?? []).map((f) => (
                <div
                  key={f.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium text-[var(--text-h)]">
                      {f.label}
                    </span>
                    <span className="font-mono text-xs text-[var(--text-muted)]">
                      {f.code}
                    </span>
                    <StatusPill label={f.kind} tone="neutral" dot={false} />
                  </div>
                  <Switch
                    checked={f.isActive}
                    disabled={!canConfigure}
                    ariaLabel={f.label}
                    onChange={(isActive) =>
                      void updateLotField(f.id, { isActive }).then(() =>
                        reloadFields(),
                      )
                    }
                  />
                </div>
              ))}
            </div>
          )}

          {canConfigure && (
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_140px_auto] items-end gap-2 border-t border-[var(--border)] pt-3 [&_.ui-field]:mb-0!">
              <Input
                label={t("inventory.settings.fieldKey")}
                placeholder="warranty"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              <Input
                label={t("inventory.settings.fieldLabel")}
                placeholder="Warranty Period"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
              <SearchableSelect
                label={t("inventory.settings.fieldType")}
                value={kind}
                options={LOT_FIELD_KINDS.map((ft) => ({
                  value: ft,
                  label: ft,
                }))}
                onValueChange={(v) => setKind(v as LotFieldKind)}
              />
              <Button
                variant="primary"
                size="sm"
                className="h-[36px]"
                disabled={addingField || !code.trim() || !label.trim()}
                onClick={() => void addField()}
              >
                <Plus size={14} aria-hidden="true" />
                {t("inventory.settings.addField")}
              </Button>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
