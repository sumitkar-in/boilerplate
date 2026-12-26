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
import { listSuggestions, matchLine } from "../../api/reconciliation";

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
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  if (!data?.rows.length) return null;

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
