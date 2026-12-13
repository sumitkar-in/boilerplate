import type { TFunction } from "i18next";
import { SERIES_RESET_POLICIES } from "@boilerplate/contracts";
import type { SchemaFieldSpec } from "@boilerplate/ui-common";
import type { VoucherType } from "../../api";

/** Field list of the series form: the type and code are fixed once the series exists. */
export function seriesFields(
  t: TFunction,
  types: VoucherType[],
  editing: boolean,
): SchemaFieldSpec[] {
  return [
    {
      key: "voucherTypeId",
      label: t("accounting.voucherTypes.title"),
      type: "select",
      required: true,
      disabled: editing,
      options: [
        { value: "", label: t("accounting.voucherTypes.selectType") },
        ...types
          .filter((x) => x.isActive)
          .map((x) => ({ value: x.id, label: `${x.code} ${x.name}` })),
      ],
    },
    {
      key: "code",
      label: t("accounting.voucherTypes.seriesCode"),
      maxLength: 32,
      required: !editing,
      disabled: editing,
    },
    {
      key: "name",
      label: t("accounting.voucherTypes.name"),
      maxLength: 255,
      required: true,
      colSpan: 2,
    },
    {
      key: "prefixTemplate",
      label: t("accounting.voucherTypes.prefix"),
      maxLength: 32,
      placeholder: t("accounting.voucherTypes.prefixHint"),
    },
    {
      key: "padding",
      label: t("accounting.voucherTypes.padding"),
      type: "number",
    },
    {
      key: "resetPolicy",
      label: t("accounting.voucherTypes.reset"),
      type: "select",
      options: [
        { value: "", label: t("accounting.voucherTypes.serverDefault") },
        ...SERIES_RESET_POLICIES.map((p) => ({
          value: p,
          label: t(`accounting.voucherTypes.resets.${p}`),
        })),
      ],
    },
    {
      key: "fiscalYearStartMonth",
      label: t("accounting.voucherTypes.fyStart"),
      type: "number",
    },
    {
      key: "isDefault",
      label: t("accounting.voucherTypes.default"),
      type: "checkbox",
    },
    ...(editing
      ? [
          {
            key: "isActive",
            label: t("accounting.voucherTypes.active"),
            type: "checkbox" as const,
          },
        ]
      : []),
  ];
}
