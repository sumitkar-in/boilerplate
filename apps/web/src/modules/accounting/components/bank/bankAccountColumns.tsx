import type { TFunction } from "i18next";
import {
  Button,
  StatusPill,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import type { BankAccount } from "../../api/bankAccounts";

const plain = { filterable: false, sortable: false } as const;

type Actions = {
  onEdit: (a: BankAccount) => void;
  onOpening: (a: BankAccount) => void;
  onDelete: (a: BankAccount) => void;
};

/** Columns of the bank account table; the buttons show only when handlers are given. */
export function bankAccountColumns(
  t: TFunction,
  actions?: Actions,
): AdvancedTableColumn<BankAccount>[] {
  const text = (
    key: string,
    value: (a: BankAccount) => string,
  ): AdvancedTableColumn<BankAccount> => ({
    key,
    title: t(`accounting.bank.${key}`),
    ...plain,
    getValue: value,
  });
  return [
    text("code", (a) => a.code),
    text("name", (a) => a.name),
    text("accountType", (a) => t(`accounting.bank.types.${a.accountType}`)),
    text("bankName", (a) => a.bankName),
    text("accountLast4", (a) => `••${a.accountLast4}`),
    {
      ...text("isActive", (a) => String(a.isActive)),
      render: (a) => (
        <StatusPill
          label={t(
            a.isActive
              ? "accounting.branches.active"
              : "accounting.branches.inactive",
          )}
          tone={a.isActive ? "success" : "neutral"}
          dot={false}
        />
      ),
    },
    ...(actions
      ? [
          {
            key: "actions",
            title: "",
            ...plain,
            getValue: () => "",
            render: (a: BankAccount) => (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => actions.onEdit(a)}
                >
                  {t("accounting.costCentres.edit")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => actions.onOpening(a)}
                >
                  {t("accounting.bank.opening")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => actions.onDelete(a)}
                >
                  {t("accounting.costCentres.delete")}
                </Button>
              </>
            ),
          },
        ]
      : []),
  ];
}
