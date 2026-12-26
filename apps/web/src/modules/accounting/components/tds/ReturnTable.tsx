import { useTranslation } from "react-i18next";
import { Button, MoneyDisplay } from "@boilerplate/ui-common";
import type { QuarterReturn } from "../../api/withholdingReturns";

const COLUMNS = [
  "payee",
  "section",
  "document",
  "base",
  "tax",
  "challan",
  "certificate",
] as const;
type Props = {
  report: QuarterReturn;
  chosen: string[];
  onToggle: (voucherId: string) => void;
  onIssue?: (partyId: string) => void;
};

export function ReturnTable({ report, chosen, onToggle, onIssue }: Props) {
  const { t } = useTranslation();
  const issued = new Map(report.issued.map((i) => [i.partyId, i.issuedOn]));
  return (
    <div className="overflow-x-auto">
      <table className="ui-table w-full">
        <thead>
          <tr>
            {COLUMNS.map((c) => (
              <th key={c}>{t(`accounting.tdsReturns.cols.${c}`)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {report.rows.map((r) => (
            <tr key={r.voucherId}>
              <td>
                {r.party} {r.pan ?? t("accounting.tdsReturns.noPan")}
              </td>
              <td>{r.sectionCode}</td>
              <td>
                {r.number} · {r.date}
              </td>
              <td className="text-right">
                <MoneyDisplay minorUnits={r.baseMinor} currency={r.currency} />
              </td>
              <td className="text-right">
                <MoneyDisplay
                  minorUnits={r.amountMinor}
                  currency={r.currency}
                />
              </td>
              <td>
                {r.challanNo ? (
                  `${r.challanNo} · ${r.paidOn}`
                ) : (
                  <input
                    type="checkbox"
                    aria-label={`${t("accounting.tdsReturns.challan")} ${r.number}`}
                    checked={chosen.includes(r.voucherId)}
                    onChange={() => onToggle(r.voucherId)}
                  />
                )}
              </td>
              <td>
                {issued.get(r.partyId) ??
                  (onIssue && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onIssue(r.partyId)}
                    >
                      {t("accounting.tdsReturns.markIssued")}
                    </Button>
                  ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
