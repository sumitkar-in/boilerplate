import { useTranslation } from "react-i18next";
import { MoneyDisplay } from "@boilerplate/ui-common";
import type { BatchDetail } from "../../api/paymentBatches";

type Props = {
  batch: BatchDetail;
  failed: string[];
  /** Set while the batch can be confirmed, so lines the bank refused can be ticked. */
  onToggle?: (lineId: string) => void;
};

export function BatchLines({ batch, failed, onToggle }: Props) {
  const { t } = useTranslation();
  return (
    <div className="overflow-x-auto">
      <table className="ui-table">
        <thead>
          <tr>
            <th>{t("accounting.batches.supplier")}</th>
            <th>{t("accounting.batches.bill")}</th>
            <th>{t("accounting.reports.amount")}</th>
            <th>
              {t(
                onToggle
                  ? "accounting.batches.notPaid"
                  : "accounting.drafts.status",
              )}
            </th>
          </tr>
        </thead>
        <tbody>
          {batch.lines.map((line) => (
            <tr key={line.id}>
              <td>{line.partyName}</td>
              <td>{line.billNo}</td>
              <td>
                <MoneyDisplay
                  minorUnits={line.amountMinor}
                  currency={batch.currency}
                />
              </td>
              <td>
                {onToggle ? (
                  <input
                    type="checkbox"
                    aria-label={`${t("accounting.batches.notPaid")}: ${line.billNo}`}
                    checked={failed.includes(line.id)}
                    onChange={() => onToggle(line.id)}
                  />
                ) : (
                  t(`accounting.batches.lineStatuses.${line.status}`)
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
