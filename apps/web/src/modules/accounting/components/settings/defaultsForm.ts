import type { TFunction } from "i18next";
import type { SchemaFieldSpec } from "@boilerplate/ui-common";
import type { Branch } from "../../api/branches";

export type LedgerChoice = { id: string; name: string; nature: string };
type Cash = { id: string; name: string }[];

export function defaultsFields(
  t: TFunction,
  ledgers: LedgerChoice[],
  cash: Cash,
  branches: Branch[],
): SchemaFieldSpec[] {
  const select = (
    key: string,
    choices: { id: string; name: string }[],
  ): SchemaFieldSpec => ({
    key,
    label: t(`accounting.defaults.${key}`),
    type: "select",
    options: [
      { value: "", label: "—" },
      ...choices.map((c) => ({ value: c.id, label: c.name })),
    ],
  });
  return [
    select(
      "salesLedgerId",
      ledgers.filter((l) => l.nature === "income"),
    ),
    select(
      "purchaseLedgerId",
      ledgers.filter((l) => l.nature === "expense" || l.nature === "asset"),
    ),
    select(
      "cashLedgerId",
      cash,
    ),
    select(
      "bankLedgerId",
      cash,
    ),
    select(
      "badDebtLedgerId",
      ledgers.filter((l) => l.nature === "expense"),
    ),
    select(
      "cashDifferenceLedgerId",
      ledgers.filter((l) => l.nature === "expense" || l.nature === "income"),
    ),
    select("branchId", branches),
    {
      key: "blockNegativeCash",
      label: t("accounting.defaults.blockNegativeCash"),
      type: "checkbox",
    },
  ];
}

export const printFields = (t: TFunction): SchemaFieldSpec[] =>
  ["title", "footer", "terms"].map((key) => ({
    key,
    label: t(`accounting.defaults.print.${key}`),
  }));

/** An emptied choice clears the default. */
export const toDefaultsBody = (values: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(values).map(([k, v]) =>
      k === "blockNegativeCash"
        ? [k, v === true || v === "true"]
        : [k, v === "" ? null : v],
    ),
  );
