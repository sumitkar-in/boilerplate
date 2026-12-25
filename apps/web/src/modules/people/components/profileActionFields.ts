import type { TFunction } from "i18next";
import type { SchemaFieldSpec } from "@boilerplate/ui-common";
import {
  HR_IDENTIFIER_KINDS,
  HR_PAYROLL_STATUSES,
} from "@boilerplate/contracts";

export type ProfileAction =
  | "confirm"
  | "leave"
  | "rejoin"
  | "identifier"
  | "payroll";

const date = (key: string, label: string): SchemaFieldSpec => ({
  key,
  label,
  required: true,
  placeholder: "YYYY-MM-DD",
});

/** The form fields of each action on a profile. */
export function actionFields(
  action: ProfileAction,
  t: TFunction,
): SchemaFieldSpec[] {
  const opts = (values: readonly string[], base: string) =>
    values.map((v) => ({ value: v, label: t(`${base}.${v}`) }));
  switch (action) {
    case "confirm":
      return [
        date("confirmationDate", t("people.profiles.confirmationDate")),
      ];
    case "leave":
      return [
        date("leavingDate", t("people.profiles.leavingDate")),
        { key: "leaveReason", label: t("people.history.reason") },
      ];
    case "rejoin":
      return [
        date("joiningDate", t("people.profiles.joiningDate")),
        { key: "remarks", label: t("people.payroll.remarks") },
      ];
    case "payroll":
      return [
        {
          key: "status",
          label: t("people.profiles.status"),
          type: "select",
          required: true,
          options: opts(HR_PAYROLL_STATUSES, "people.payrollStatuses"),
        },
        {
          key: "effectiveMonth",
          label: t("people.payroll.month"),
          required: true,
          placeholder: "YYYY-MM",
        },
        { key: "remarks", label: t("people.payroll.remarks") },
      ];
    default:
      return [
        {
          key: "kind",
          label: t("people.identifiers.kind"),
          type: "select",
          required: true,
          options: opts(HR_IDENTIFIER_KINDS, "people.identifierKinds"),
        },
        { key: "value", label: t("people.identifiers.value"), required: true },
      ];
  }
}
