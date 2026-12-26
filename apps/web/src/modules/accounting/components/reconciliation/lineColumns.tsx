import type { TFunction } from "i18next";
import {
  Button,
  MoneyDisplay,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import type { StatementLine } from "../../api/reconciliation";

const plain = { filterable: false, sortable: false } as const;

/** Columns of the statement lines; Match or Unmatch shows only when handlers are given. */
export function lineColumns(
  t: TFunction,
  currency: string,
  actions?: {
    onMatch: (l: StatementLine) => void;
    onUnmatch: (l: StatementLine) => void;
    onBook: (l: StatementLine) => void;
  },
): AdvancedTableColumn<StatementLine>[] {
  const text = (
    key: string,
    value: (l: StatementLine) => string,
  ): AdvancedTableColumn<StatementLine> => ({
    key,
    title: t(`accounting.reconciliation.cols.${key}`),
    ...plain,
    getValue: value,
  });
  return [
    text("date", (l) => l.lineDate),
    text("description", (l) => l.description),
    text("reference", (l) => l.reference),
    {
      ...text("amount", (l) => l.amountMinor),
      align: "right" as const,
      render: (l) => (
        <MoneyDisplay minorUnits={l.amountMinor} currency={currency} />
      ),
    },
    text("matched", (l) => l.matches.map((m) => m.number).join(", ")),
    ...(actions
      ? [
          {
            key: "actions",
            title: "",
            isAction: true,
            render: (l: StatementLine) => (
              <span className="inline-flex w-max gap-1.5">
                {!l.matches.length && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => actions.onBook(l)}
                  >
                    {t("accounting.suggestions.book")}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    l.matches.length ? actions.onUnmatch(l) : actions.onMatch(l)
                  }
                >
                  {t(
                    l.matches.length
                      ? "accounting.reconciliation.unmatch"
                      : "accounting.reconciliation.match",
                  )}
                </Button>
              </span>
            ),
          },
        ]
      : []),
  ];
}
