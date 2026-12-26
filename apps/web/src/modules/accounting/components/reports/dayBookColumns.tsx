import type { AdvancedTableColumn } from "@boilerplate/ui-common";
import { MoneyDisplay } from "@boilerplate/ui-common";
import type { TFunction } from "i18next";
import { PdfButton } from "../../../../core/components/PdfButton";
import type { DayBookRow } from "../../api";
import { AttachmentsButton } from "../AttachmentsButton";

export function dayBookColumns(
  t: TFunction,
  branchById: Map<string, { code: string }>,
): AdvancedTableColumn<DayBookRow>[] {
  const plain = { sortable: false, filterable: false } as const;
  return [
    {
      key: "voucherDate",
      title: t("accounting.reports.date"),
      ...plain,
      getValue: (r) => r.voucherDate,
    },
    {
      key: "number",
      title: t("accounting.reports.number"),
      ...plain,
      getValue: (r) => r.number,
    },
    {
      key: "type",
      title: t("accounting.reports.type"),
      ...plain,
      getValue: (r) => r.voucherTypeName,
    },
    {
      key: "branch",
      title: t("accounting.reports.branch"),
      ...plain,
      getValue: (r) =>
        r.branchId ? (branchById.get(r.branchId)?.code ?? "?") : "",
    },
    {
      key: "narration",
      title: t("accounting.reports.narration"),
      ...plain,
      getValue: (r) => r.narration,
    },
    {
      key: "total",
      title: t("accounting.reports.amount"),
      ...plain,
      align: "right",
      getValue: (r) => r.totalMinor,
      render: (r) => (
        <MoneyDisplay minorUnits={r.totalMinor} currency={r.currency} />
      ),
    },
    {
      key: "pdf",
      title: "",
      ...plain,
      getValue: () => "",
      render: (r) => (
        <div className="flex justify-end gap-1">
          <AttachmentsButton voucherId={r.id} />
          <PdfButton
            path={`/accounting/vouchers/${r.id}/pdf`}
            variant="ghost"
          />
        </div>
      ),
    },
  ];
}
