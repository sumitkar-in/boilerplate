import { useTranslation } from "react-i18next";
import { SYSTEM_LEDGER_ROLES } from "@boilerplate/contracts";
import { Card, SearchableSelect, useToast } from "@boilerplate/ui-common";
import type { LedgerOption } from "../../api/documents";
import { putSystemLedgers, type SettingsMaps } from "../../api/settings";

type Props = {
  maps: SettingsMaps;
  ledgers: LedgerOption[];
  canConfigure: boolean;
  onSaved: () => void;
};

/** Which ledger plays each system role. Each role only offers ledgers of the nature it needs. */
export function SystemLedgersCard({
  maps,
  ledgers,
  canConfigure,
  onSaved,
}: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const current = new Map(maps.systemLedgers.map((s) => [s.role, s.ledgerId]));

  async function change(role: string, ledgerId: string) {
    if (!ledgerId || ledgerId === current.get(role)) return;
    try {
      await putSystemLedgers([{ role, ledgerId }]);
      showToast(t("accounting.settings.saved"), "success");
      onSaved();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.settings.failed"),
        "error",
      );
    }
  }

  return (
    <Card title={t("accounting.settings.systemTitle")}>
      <div className="flex flex-col gap-3">
        <p className="ui-field__hint">{t("accounting.settings.systemHint")}</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {SYSTEM_LEDGER_ROLES.map((role) => (
            <SearchableSelect
              key={role}
              label={t(`accounting.settings.roles.${role}`)}
              value={current.get(role) ?? ""}
              disabled={!canConfigure}
              options={ledgers
                .filter((l) => l.nature === maps.roleNatures[role])
                .map((l) => ({ value: l.id, label: `${l.code} ${l.name}` }))}
              searchPlaceholder={t("accounting.documents.search")}
              onValueChange={(id) => void change(role, id)}
            />
          ))}
        </div>
      </div>
    </Card>
  );
}
