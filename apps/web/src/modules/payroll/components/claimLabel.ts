import type { TFunction } from "i18next";
import type { Declaration } from "../api/self";

/** What a proof is for, in words. */
export function claimLabel(t: TFunction, d: Declaration, claim: string) {
  if (claim === "previous") return t("payroll.self.previousIncome");
  const item = d.catalogue.find((c) => c.code === claim);
  if (item) return item.label;
  const rent = d.rent.find((r) => r.id === claim);
  return rent
    ? `${t("payroll.self.monthlyRent")} ${rent.fromMonth} - ${rent.toMonth}`
    : claim;
}
