import type { TFunction } from "i18next";
import { Eye } from "lucide-react";
import {
  Button,
  MoneyDisplay,
  StatusPill,
  type AdvancedTableColumn,
  type StatusTone,
} from "@boilerplate/ui-common";
import { PdfButton } from "../../../../core/components/PdfButton";
import type { VoucherListRow } from "../../api/voucherList";
import { AttachmentsButton } from "../AttachmentsButton";
import { ReverseButton } from "./ReverseButton";

const TONE: Record<VoucherListRow["status"], StatusTone> = {
  posted: "success",
  reversed: "neutral",
  draft: "info",
  submitted: "warning",
  rejected: "danger",
  failed: "danger",
  cancelled: "neutral",
};

/** The documents a customer is given on paper. */
const INVOICE_KINDS = ["sales", "credit_note"];

type Actions = {
  canReverse: boolean;
  openDraft: (id: string) => void;
  onChanged: () => void;
};

export function voucherListColumns(
  t: TFunction,
  actions: Actions,
): AdvancedTableColumn<VoucherListRow>[] {
  const plain = { sortable: false, filterable: false } as const;
  const text = (
    key: string,
    title: string,
    getValue: (r: VoucherListRow) => string,
  ) => ({ key, title: t(title), ...plain, getValue });
  return [
    text("date", "accounting.reports.date", (r) => r.voucherDate),
    text("number", "accounting.reports.number", (r) => r.number ?? ""),
    text("reference", "accounting.entry.reference", (r) => r.reference ?? ""),
    text("kind", "accounting.reports.type", (r) =>
      t(`accounting.voucherTypes.kinds.${r.kind}`, r.kind),
    ),
    text("narration", "accounting.reports.narration", (r) => r.narration ?? ""),
    {
      ...text("total", "accounting.reports.amount", (r) => r.totalMinor),
      align: "right",
      render: (r) => (
        <MoneyDisplay minorUnits={r.totalMinor} currency={r.currency} />
      ),
    },
    {
      ...text("status", "accounting.drafts.status", (r) => r.status),
      render: (r) => (
        <StatusPill
          label={t(`accounting.voucherList.statuses.${r.status}`)}
          tone={TONE[r.status]}
        />
      ),
    },
    {
      key: "actions",
      title: "",
      ...plain,
      isAction: true,
      render: (r) =>
        r.source === "draft" ? (
          <Button
            size="sm"
            variant="ghost"
            aria-label={t("accounting.drafts.open")}
            onClick={() => actions.openDraft(r.id)}
          >
            <Eye size={14} aria-hidden="true" />
          </Button>
        ) : (
          <div className="flex justify-end gap-1">
            <AttachmentsButton voucherId={r.id} />
            {INVOICE_KINDS.includes(r.kind) && (
              <PdfButton
                path={`/accounting/invoices/${r.id}/pdf`}
                variant="ghost"
                label={t("accounting.voucherList.printInvoice")}
              />
            )}
            <PdfButton
              path={`/accounting/vouchers/${r.id}/pdf`}
              variant="ghost"
            />
            {actions.canReverse && r.status === "posted" && (
              <ReverseButton
                id={r.id}
                number={r.number ?? ""}
                onDone={actions.onChanged}
              />
            )}
          </div>
        ),
    },
  ];
}
