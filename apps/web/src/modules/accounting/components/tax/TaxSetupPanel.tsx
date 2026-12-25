import { LutCard } from "./LutCard";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { getLedgerMap, type TaxSettings } from "../../api/tax";
import { LedgerMapCard } from "./LedgerMapCard";
import { TaxSettingsCard } from "./TaxSettingsCard";

type Props = {
  settings: TaxSettings | null;
  canConfigure: boolean;
  onSaved: () => void;
};

/**
 * Settings and the ledger map, collapsed because they are set once. The ledger map (and the ledger list it
 * needs) is fetched only when the panel is opened, so the tab opens with a single list request.
 */
export function TaxSetupPanel({ settings, canConfigure, onSaved }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const missing = settings !== null && !settings.jurisdictionCode;
  return (
    <div className="px-4 pt-3">
      <details
        className="rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 py-2.5"
        open={open}
        onToggle={(e) => setOpen(e.currentTarget.open)}
      >
        <summary className="cursor-pointer select-none text-sm font-medium text-[var(--text-h)]">
          {t("accounting.tax.setupTitle")}
          {missing && (
            <span className="ms-2 text-xs font-normal text-[var(--danger)]">
              {t("accounting.tax.setupMissing")}
            </span>
          )}
        </summary>
        {open && (
          <div className="flex flex-col gap-4 pt-3">
            {settings && (
              <>
                <TaxSettingsCard
                  settings={settings}
                  canConfigure={canConfigure}
                  onSaved={onSaved}
                />
                <LutCard
                  settings={settings}
                  canConfigure={canConfigure}
                  onSaved={onSaved}
                />
              </>
            )}
            <LedgerMapLoader canConfigure={canConfigure} onSaved={onSaved} />
          </div>
        )}
      </details>
    </div>
  );
}

function LedgerMapLoader({ canConfigure, onSaved }: Omit<Props, "settings">) {
  const { t } = useTranslation();
  const { data, reload } = useAsyncData(
    useCallback(() => getLedgerMap(), []),
    t("accounting.loadFailed"),
  );
  return (
    <LedgerMapCard
      key={JSON.stringify(data)}
      entries={data?.entries ?? []}
      canConfigure={canConfigure}
      onSaved={() => {
        void reload();
        onSaved();
      }}
    />
  );
}
