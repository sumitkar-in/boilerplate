import type { TFunction } from "i18next";
import type { Claim } from "./api/claims";
import { col } from "./components/col";
import { money } from "./components/money";

export const claimColumns = <T extends Claim>(t: TFunction, locale: string) => [
  col<T>("kind", t("payroll.claims.kind"), (r) =>
    t(`payroll.claims.kinds.${r.kind}`),
  ),
  col<T>("amount", t("payroll.claims.amount"), (r) =>
    money(r.amountMinor, r.currency, locale),
  ),
  col<T>("reason", t("payroll.claims.reason"), (r) => r.reason),
  col<T>("status", t("payroll.status"), (r) =>
    t(`payroll.claims.statuses.${r.status}`),
  ),
];
