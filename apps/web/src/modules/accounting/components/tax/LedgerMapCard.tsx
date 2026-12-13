import { componentName } from "./componentName";
import { useTranslation } from "react-i18next";
import {
  Card,
  SearchableSelect,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { listLedgers } from "../../api/documents";
import { putLedgerMap, type LedgerMapEntry } from "../../api/tax";

type Props = {
  entries: LedgerMapEntry[];
  canConfigure: boolean;
  onSaved: () => void;
};

/** The ledger each tax component posts to. Choose a ledger of the right nature; the server checks it. */
export function LedgerMapCard({ entries, canConfigure, onSaved }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { data } = useAsyncData(listLedgers, t("accounting.loadFailed"));
  const options = (data?.rows ?? []).map((l) => ({
    value: l.id,
    label: `${l.code} ${l.name}`,
    description: l.nature,
  }));

  async function change(entry: LedgerMapEntry, ledgerId: string) {
    if (!ledgerId || ledgerId === entry.ledgerId) return;
    try {
      await putLedgerMap([{ ...entry, ledgerId }]);
      showToast(t("accounting.tax.settingsSaved"), "success");
      onSaved();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.tax.failed"),
        "error",
      );
    }
  }

  return (
    <Card title={t("accounting.tax.ledgerMapTitle")}>
      <div className="flex flex-col gap-3">
        <p className="text-xs text-[var(--text-muted)] m-0">
          {t("accounting.tax.ledgerMapHint")}
        </p>
        {entries.length === 0 && (
          <p className="text-sm text-[var(--text-muted)] m-0">
            {t("accounting.tax.ledgerMapEmpty")}
          </p>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 [&_.ui-field]:mb-0!">
          {entries.map((e) => (
            <SearchableSelect
              key={`${e.direction}-${e.component}-${e.treatment}`}
              label={`${componentName(e.component)}: ${t(`accounting.tax.treatments.${e.treatment}`)}`}
              value={e.ledgerId}
              options={options}
              disabled={!canConfigure}
              searchPlaceholder={t("accounting.documents.search")}
              onValueChange={(id) => void change(e, id)}
            />
          ))}
        </div>
      </div>
    </Card>
  );
}
