import type { TFunction } from "i18next";
import { MSME_CLASSES } from "@boilerplate/contracts";
import type { SchemaFieldSpec } from "@boilerplate/ui-common";

/** What decides how soon a supplier must be paid under the MSME law. */
export const msmeFields = (
  t: TFunction,
  canWrite: boolean,
  isSupplier: boolean,
): SchemaFieldSpec[] =>
  isSupplier
    ? [
        {
          key: "msmeClass",
          label: t("accounting.msme.class"),
          type: "select",
          disabled: !canWrite,
          options: [
            { value: "", label: t("accounting.msme.none") },
            ...MSME_CLASSES.map((c) => ({
              value: c,
              label: t(`accounting.msme.classes.${c}`),
            })),
          ],
        },
        {
          key: "agreedCreditDays",
          label: t("accounting.msme.agreedDays"),
          type: "number",
          disabled: !canWrite,
        },
      ]
    : [];
