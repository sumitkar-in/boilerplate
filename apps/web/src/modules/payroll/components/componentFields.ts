import {
  PAYROLL_COMPONENT_CALCS,
  PAYROLL_COMPONENT_KINDS,
  PAYROLL_STATUTORY_CODES,
} from "@boilerplate/contracts";
import type { SchemaFieldSpec } from "@boilerplate/ui-common";

type T = (key: string) => string;
type Option = { value: string; label: string };

const opt = (values: readonly string[], base: string, t: T): Option[] =>
  values.map((v) => ({ value: v, label: t(`${base}.${v}`) }));

/** The fields of the component form: what it is, how it is worked out, and the two ledgers it posts to. */
export function componentFields(
  t: T,
  ledgerOptions: Option[],
  editing: boolean,
): SchemaFieldSpec[] {
  const ledger = (key: string): SchemaFieldSpec => ({
    key,
    label: t(`payroll.components.${key}`),
    type: "select",
    options: ledgerOptions,
  });
  return [
    {
      key: "code",
      label: t("payroll.code"),
      required: true,
      disabled: editing,
    },
    { key: "name", label: t("payroll.name"), required: true },
    {
      key: "kind",
      label: t("payroll.components.kind"),
      type: "select",
      required: true,
      options: opt(PAYROLL_COMPONENT_KINDS, "payroll.kinds", t),
    },
    {
      key: "calc",
      label: t("payroll.components.calc"),
      type: "select",
      required: true,
      options: opt(PAYROLL_COMPONENT_CALCS, "payroll.calcs", t),
    },
    {
      key: "formula",
      label: t("payroll.components.formula"),
      placeholder: t("payroll.components.formulaHint"),
      colSpan: 2,
    },
    {
      key: "statutory",
      label: t("payroll.components.statutory"),
      type: "select",
      options: [
        { value: "", label: t("payroll.none") },
        ...opt(PAYROLL_STATUTORY_CODES, "payroll.statutory", t),
      ],
    },
    ledger("expenseLedgerId"),
    ledger("payableLedgerId"),
    {
      key: "taxable",
      label: t("payroll.components.taxable"),
      type: "checkbox",
    },
    {
      key: "countsInGross",
      label: t("payroll.components.countsInGross"),
      type: "checkbox",
    },
    {
      key: "prorate",
      label: t("payroll.components.prorate"),
      type: "checkbox",
    },
  ];
}
