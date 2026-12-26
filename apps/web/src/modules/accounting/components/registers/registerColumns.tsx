import type { TFunction } from "i18next";
import type { RegisterSide } from "@boilerplate/contracts";
import {
  MoneyDisplay,
  StatusPill,
  type AdvancedTableColumn,
  type StatusTone,
} from "@boilerplate/ui-common";
import { PdfButton } from "../../../../core/components/PdfButton";
import type { RegisterAmount, RegisterRow } from "../../api/registers";
import { AttachmentsButton } from "../AttachmentsButton";
import { NoteButton } from "./NoteButton";

const TONE: Record<RegisterRow["status"], StatusTone> = {
  posted: "success",
  reversed: "neutral",
  reversal: "warning",
};
const plain = { sortable: false, filterable: false } as const;

export function registerColumns(
  t: TFunction,
  side: RegisterSide,
  options: { notesOnly?: boolean; onChanged: () => void; canPost: boolean },
): AdvancedTableColumn<RegisterRow>[] {
  const text = (
    key: string,
    title: string,
    getValue: (r: RegisterRow) => string,
  ) => ({
    key,
    title: t(title),
    ...plain,
    getValue,
  });
  const money = (key: RegisterAmount) => ({
    ...text(key, `accounting.registers.amounts.${key}`, (r) => r[key] ?? ""),
    align: "right" as const,
    render: (r: RegisterRow) =>
      r[key] === null ? null : (
        <MoneyDisplay minorUnits={r[key]} currency={r.currency} />
      ),
  });
  const purchase: AdvancedTableColumn<RegisterRow>[] = [
    text("itc", "accounting.registers.itc", (r) =>
      r.itc ? t(`accounting.registers.itcStatus.${r.itc}`) : "",
    ),
    text("receipt", "accounting.registers.receipt", (r) =>
      r.receipt
        ? [
            t(`accounting.registers.receiptStatus.${r.receipt.status}`),
            ...r.receipt.receipts,
          ].join(" ")
        : "",
    ),
  ];
  return [
    text("date", "accounting.reports.date", (r) => r.date),
    text("number", "accounting.reports.number", (r) => r.number),
    text(
      "documentNo",
      `accounting.registers.documentNo.${side}`,
      (r) => r.documentNo,
    ),
    text(
      "party",
      `accounting.registers.party.${side}`,
      (r) => r.partyName ?? "",
    ),
    text("gstin", "accounting.registers.gstin", (r) => r.buyerGstin ?? ""),
    ...(options.notesOnly
      ? [
          text(
            "originalNumber",
            `accounting.registers.note.against.${side}`,
            (r) => r.originalNumber ?? "",
          ),
          text("reason", "accounting.registers.note.reason", (r) =>
            r.reason ? t(`accounting.registers.note.reasons.${r.reason}`) : "",
          ),
        ]
      : []),
    text("kind", "accounting.reports.type", (r) =>
      t(`accounting.voucherTypes.kinds.${r.kind}`, r.kind),
    ),
    ...(
      ["value", "cgst", "sgst", "igst", "cess", "otherTax", "total"] as const
    ).map(money),
    money("paid"),
    money("outstanding"),
    text("dueDate", "accounting.bills.dueDate", (r) => r.dueDate ?? ""),
    ...(side === "purchase" ? purchase : []),
    {
      ...text("status", "accounting.drafts.status", (r) => r.status),
      render: (r) => (
        <StatusPill
          label={t(`accounting.registers.statuses.${r.status}`)}
          tone={TONE[r.status]}
        />
      ),
    },
    {
      key: "actions",
      title: "",
      ...plain,
      isAction: true,
      render: (r) => (
        <div className="flex w-max justify-end gap-1">
          {options.canPost && r.status === "posted" && r.kind === side && (
            <NoteButton
              voucherId={r.id}
              number={r.documentNo}
              side={side}
              onDone={options.onChanged}
            />
          )}
          <AttachmentsButton voucherId={r.sourceId} />
          <PdfButton
            path={`/accounting/vouchers/${r.id}/pdf`}
            variant="ghost"
          />
        </div>
      ),
    },
  ];
}
