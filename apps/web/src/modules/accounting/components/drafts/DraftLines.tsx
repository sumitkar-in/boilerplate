import { useTranslation } from "react-i18next";
import { MoneyDisplay } from "@boilerplate/ui-common";
import type { LedgerOption } from "../../api/documents";
import type { VoucherDraft } from "../../api/drafts";
import { DraftDocumentSummary } from "./DraftDocumentSummary";

type Props = { draft: VoucherDraft; ledgers: LedgerOption[] };

export function DraftLines({ draft, ledgers }: Props) {
  const { t } = useTranslation();
  const name = new Map(ledgers.map((l) => [l.id, `${l.code} ${l.name}`]));
  const { document } = draft.payload;
  if (document) return <DraftDocumentSummary draft={draft} />;
  return (
    <div className="overflow-x-auto">
      <table className="ui-table">
        <thead>
          <tr>
            <th>{t("accounting.reports.ledger")}</th>
            <th>{t("accounting.entry.debit")}</th>
            <th>{t("accounting.entry.credit")}</th>
          </tr>
        </thead>
        <tbody>
          {draft.payload.lines.map((line, i) => (
            <tr key={i}>
              <td>{name.get(line.ledgerId) ?? line.ledgerId}</td>
              {(["debit", "credit"] as const).map((side) => (
                <td key={side}>
                  {line.side === side && (
                    <MoneyDisplay
                      minorUnits={line.minor}
                      currency={draft.currency}
                    />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {draft.payload.narration && (
        <p className="text-sm">{draft.payload.narration}</p>
      )}
    </div>
  );
}
