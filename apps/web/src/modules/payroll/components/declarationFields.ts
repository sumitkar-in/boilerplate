import type { TFunction } from "i18next";
import { PAYROLL_TDS_REGIMES } from "@boilerplate/contracts";
import type { Declaration } from "../api/self";
import { ITEM, rentBlocks, rentKey } from "./declarationForm";

export function declarationFields(t: TFunction, d: Declaration) {
  const amount = (key: string, label: string) => ({
    key,
    label,
    placeholder: t("payroll.minorHint"),
  });
  const cities = (i: number) => [
    { value: "", label: t("payroll.none") },
    ...[...new Set([...d.cities, d.rent[i]?.city, "OTHER"])]
      .filter(Boolean)
      .map((c) => ({
        value: c as string,
        label: c === "OTHER" ? t("payroll.self.otherCity") : (c as string),
      })),
  ];
  return [
    {
      key: "regime",
      label: t("payroll.settings.tdsRegime"),
      type: "select" as const,
      options: [
        { value: "", label: t("payroll.pay.useDefault") },
        ...PAYROLL_TDS_REGIMES.map((r) => ({ value: r, label: r })),
      ],
    },
    amount("previousIncomeMinor", t("payroll.self.previousIncome")),
    amount("previousTdsMinor", t("payroll.self.previousTds")),
    ...d.catalogue.map((c) => amount(ITEM + c.code, c.label)),
    ...Array.from({ length: rentBlocks(d) }, (_, i) => {
      const label = (f: string) => `${t(`payroll.self.${f}`)} (${i + 1})`;
      return [
        {
          key: rentKey(i, "fromMonth"),
          label: label("rentFrom"),
          placeholder: "YYYY-MM",
        },
        {
          key: rentKey(i, "toMonth"),
          label: label("rentTo"),
          placeholder: "YYYY-MM",
        },
        amount(rentKey(i, "monthlyRentMinor"), label("monthlyRent")),
        {
          key: rentKey(i, "city"),
          label: label("city"),
          type: "select" as const,
          options: cities(i),
        },
        {
          key: rentKey(i, "landlordPan"),
          label: label("landlordPan"),
          placeholder: d.rent[i]?.hasLandlordPan
            ? t("payroll.self.panHeld")
            : undefined,
        },
      ];
    }).flat(),
  ];
}
