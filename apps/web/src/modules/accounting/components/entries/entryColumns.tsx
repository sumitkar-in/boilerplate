import type { TFunction } from "i18next";
import { Eye, Pencil } from "lucide-react";
import {
  Button,
  MoneyDisplay,
  StatusPill,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import type { Entry } from "../../api/entries";
import { DRAFT_TONE, isEditable } from "../drafts/draftStatus";

export function entryColumns(
  t: TFunction,
  onOpen: (id: string) => void,
  onEdit: ((entry: Entry) => void) | undefined,
): AdvancedTableColumn<Entry>[] {
  const plain = { sortable: false, filterable: false } as const;
  const money = (value: string | null, currency: string) =>
    value === null ? null : (
      <MoneyDisplay minorUnits={value} currency={currency} />
    );
  return [
    {
      key: "date",
      title: t("accounting.documents.date"),
      ...plain,
      getValue: (r) => r.date,
    },
    {
      key: "number",
      title: t("accounting.entries.number"),
      ...plain,
      getValue: (r) => r.number ?? "",
    },
    {
      key: "party",
      title: t("accounting.entries.party"),
      ...plain,
      getValue: (r) => r.party ?? "",
    },
    {
      key: "total",
      title: t("accounting.reports.amount"),
      ...plain,
      align: "right",
      getValue: (r) => r.totalMinor,
      render: (r) => money(r.totalMinor, r.currency),
    },
    {
      key: "unpaid",
      title: t("accounting.entries.unpaid"),
      ...plain,
      align: "right",
      getValue: (r) => r.outstandingMinor ?? "",
      render: (r) => money(r.outstandingMinor, r.currency),
    },
    {
      key: "status",
      title: t("accounting.drafts.status"),
      ...plain,
      getValue: (r) => r.status,
      render: (r) => (
        <StatusPill
          label={t(`accounting.drafts.statuses.${r.status}`)}
          tone={DRAFT_TONE[r.status]}
        />
      ),
    },
    {
      key: "actions",
      title: "",
      ...plain,
      getValue: () => "",
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            aria-label={t("accounting.drafts.open")}
            onClick={() => onOpen(r.id)}
          >
            <Eye size={14} aria-hidden="true" />
          </Button>
          {onEdit && isEditable(r.status) && (
            <Button
              size="sm"
              variant="ghost"
              aria-label={t("accounting.drafts.edit")}
              onClick={() => onEdit(r)}
            >
              <Pencil size={14} aria-hidden="true" />
            </Button>
          )}
        </div>
      ),
    },
  ];
}
