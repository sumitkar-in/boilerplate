import type { TFunction } from "i18next";
import type { Due } from "../api/suppliers";
import { moneyColumn, textColumn } from "./billColumns";

export const dueColumns = (t: TFunction) => [
  textColumn<Due>("supplier", t("retail.suppliers.name"), (r) => r.partyName),
  textColumn<Due>("billNo", t("retail.number"), (r) => r.billNo),
  textColumn<Due>("due", t("retail.suppliers.due"), (r) => r.dueDate ?? ""),
  moneyColumn<Due>(
    "outstanding",
    t("retail.suppliers.outstanding"),
    (r) => r.outstandingMinor,
    (r) => r.currency,
  ),
];
