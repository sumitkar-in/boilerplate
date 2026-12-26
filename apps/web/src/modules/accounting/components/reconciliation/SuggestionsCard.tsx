import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Card,
  MoneyDisplay,
  StatusPill,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  listSuggestions,
  matchLine,
  setMatchWindow,
} from "../../api/reconciliation";

type Props = {
  bankAccountId: string;
  currency: string;
  canEdit: boolean;
  onChanged: () => void;
};

/** Entries that look like a statement line. Each is applied only when a person says so. */
export function SuggestionsCard({
  bankAccountId,
  currency,
  canEdit,
  onChanged,
}: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const load = useCallback(
    () => listSuggestions(bankAccountId),
    [bankAccountId],
  );
  const { data, reload } = useAsyncData(load, t("accounting.loadFailed"));
  if (!data) return null;

  async function widen(days: number) {
    try {
      await setMatchWindow(days);
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.documents.failed"),
        "error",
      );
    }
  }

  async function accept(
    lineId: string,
    entry: { voucherId: string; lineNo: number },
  ) {
    try {
      await matchLine(
        lineId,
        [{ voucherId: entry.voucherId, lineNo: entry.lineNo }],
        `suggest-${lineId}-${entry.voucherId}-${crypto.randomUUID()}`,
      );
      onChanged();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.documents.failed"),
        "error",
      );
    }
  }

  return (
    <Card title={t("accounting.suggestions.title")}>
      {canEdit && (
        <label className="flex items-center gap-2 text-sm">
          {t("accounting.suggestions.window")}
          <input
            type="number"
            className="ui-input w-20"
            min={0}
            max={31}
            defaultValue={data.windowDays}
            onBlur={(e) => {
              const days = Number(e.target.value);
              if (days !== data.windowDays) void widen(days);
            }}
          />
        </label>
      )}
      <ul className="flex flex-col gap-3 text-sm">
        {data.rows.map((row) => (
          <li key={row.lineId} className="flex flex-col gap-1">
            <span className="flex flex-wrap items-center gap-2">
              {row.lineDate} · {row.description}
              <MoneyDisplay minorUnits={row.amountMinor} currency={currency} />
              <StatusPill
                label={t(
                  `accounting.suggestions.${row.sure ? "sure" : "choose"}`,
                )}
                tone={row.sure ? "success" : "warning"}
              />
            </span>
            {row.entries.map((entry) => (
              <span
                key={`${entry.voucherId}-${entry.lineNo}`}
                className="flex flex-wrap items-center gap-2 pl-4"
              >
                {entry.number} · {entry.date}
                {canEdit && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void accept(row.lineId, entry)}
                  >
                    {t("accounting.suggestions.match")}
                  </Button>
                )}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </Card>
  );
}
