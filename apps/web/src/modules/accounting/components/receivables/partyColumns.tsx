import { BookOpen, ContactRound, Wallet } from "lucide-react";
import {
  Button,
  RowActions,
  StatusPill,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import type { TFunction } from "i18next";
import type { Party } from "../../api/receivables";

const plain = { filterable: false, sortable: false } as const;

type Handlers = {
  onEdit?: (p: Party) => void;
  onDetails?: (p: Party) => void;
  onCredit?: (p: Party) => void;
  onOpening?: (p: Party) => void;
  onDelete?: (p: Party) => void;
};

/** Column definitions for the parties table; row actions appear only when a handler is given. */
export function partyColumns(
  t: TFunction,
  { onEdit, onDetails, onCredit, onOpening, onDelete }: Handlers,
): AdvancedTableColumn<Party>[] {
  return [
    {
      key: "code",
      title: t("accounting.parties.code"),
      filterable: false,
      getValue: (r) => r.code,
    },
    {
      key: "name",
      title: t("accounting.parties.name"),
      filterable: false,
      getValue: (r) => r.name,
    },
    {
      key: "kind",
      title: t("accounting.parties.kind"),
      ...plain,
      getValue: (r) => r.kind,
      render: (r) => t(`accounting.parties.kinds.${r.kind}`),
    },
    {
      key: "email",
      title: t("accounting.parties.email"),
      ...plain,
      getValue: (r) => r.email ?? "",
    },
    {
      key: "phone",
      title: t("accounting.parties.phone"),
      ...plain,
      getValue: (r) => r.phone ?? "",
    },
    {
      key: "isActive",
      title: t("accounting.parties.status"),
      ...plain,
      getValue: (r) => String(r.isActive),
      render: (r) => (
        <StatusPill tone={r.isActive ? "success" : "neutral"}>
          {t(
            r.isActive
              ? "accounting.parties.active"
              : "accounting.parties.inactive",
          )}
        </StatusPill>
      ),
    },
    {
      key: "actions",
      title: "",
      isAction: true,
      render: (r) => (
        <RowActions
          extra={
            <>
              {onOpening && (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t("accounting.parties.opening.action")}
                  title={t("accounting.parties.opening.action")}
                  onClick={() => onOpening(r)}
                >
                  <BookOpen size={14} aria-hidden="true" />
                </Button>
              )}
              {onCredit && (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t("accounting.parties.credit")}
                  title={t("accounting.parties.credit")}
                  onClick={() => onCredit(r)}
                >
                  <Wallet size={14} aria-hidden="true" />
                </Button>
              )}
              {onDetails && (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t("accounting.parties.details")}
                  title={t("accounting.parties.details")}
                  onClick={() => onDetails(r)}
                >
                  <ContactRound size={14} aria-hidden="true" />
                </Button>
              )}
            </>
          }
          editLabel={t("accounting.receivables.edit")}
          deleteLabel={t("accounting.receivables.delete")}
          onEdit={onEdit ? () => onEdit(r) : undefined}
          onDelete={onDelete ? () => onDelete(r) : undefined}
        />
      ),
    },
  ];
}
