import { useTranslation } from "react-i18next";
import { StatusPill } from "@boilerplate/ui-common";
import type { Gstr2bReport, Gstr2bRow } from "../../api/gstr2b";

const COLUMNS = [
  "supplier",
  "document",
  "books",
  "statement",
  "status",
] as const;

export function Gstr2bTable({ report }: { report: Gstr2bReport }) {
  const { t } = useTranslation();
  const side = (s: Gstr2bRow["books"]) =>
    s ? `${s.date} · ${s.taxable} + ${s.tax}` : "—";
  return (
    <div className="overflow-x-auto">
      <p>
        {report.gstin} · {report.currency} ·{" "}
        {t("accounting.gstr2b.rows", { count: report.imported })}
      </p>
      <table className="ui-table w-full">
        <thead>
          <tr>
            {COLUMNS.map((c) => (
              <th key={c}>{t(`accounting.gstr2b.cols.${c}`)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {report.rows.map((r) => (
            <tr key={`${r.supplierGstin}:${r.documentType}:${r.documentNo}`}>
              <td>{r.supplierGstin}</td>
              <td>{r.documentNo}</td>
              <td>{side(r.books)}</td>
              <td>
                {side(r.statement)}
                {r.itcAvailable === false &&
                  ` · ${t("accounting.gstr2b.noItc")}`}
              </td>
              <td>
                <StatusPill
                  label={t(`accounting.gstr2b.statuses.${r.status}`)}
                  tone={r.status === "matched" ? "success" : "neutral"}
                />
                {r.differences.length > 0 &&
                  ` ${r.differences
                    .map((d) => t(`accounting.gstr2b.differences.${d}`))
                    .join(", ")}`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
