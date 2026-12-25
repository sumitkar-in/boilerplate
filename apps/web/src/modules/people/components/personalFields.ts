import type { TFunction } from "i18next";
import type { SchemaFieldSpec } from "@boilerplate/ui-common";
import {
  HR_ADDRESS_KINDS,
  HR_GENDERS,
  HR_MARITAL_STATUSES,
  HR_RELATIONSHIPS,
} from "@boilerplate/contracts";

export type PersonalForm = "details" | "address" | "relation";

export function personalFields(
  form: PersonalForm,
  t: TFunction,
): SchemaFieldSpec[] {
  const text = (
    key: string,
    extra: Partial<SchemaFieldSpec> = {},
  ): SchemaFieldSpec => ({
    key,
    label: t(`people.personal.${key}`),
    ...extra,
  });
  const choice = (
    key: string,
    values: readonly string[],
    group: string,
    required = false,
  ) =>
    text(key, {
      type: "select",
      required,
      options: [
        { value: "", label: t("people.masters.none") },
        ...values.map((value) => ({
          value,
          label: t(`people.personal.${group}.${value}`),
        })),
      ],
    });

  if (form === "details")
    return [
      text("dateOfBirth", { placeholder: "YYYY-MM-DD" }),
      choice("gender", HR_GENDERS, "genders"),
      choice("maritalStatus", HR_MARITAL_STATUSES, "maritalStatuses"),
      text("personalEmail", { type: "email" }),
    ];
  if (form === "address")
    return [
      choice("kind", HR_ADDRESS_KINDS, "addressKinds", true),
      text("line1", { required: true }),
      text("line2"),
      text("city", { required: true }),
      text("state"),
      text("postalCode"),
      text("country", { required: true }),
    ];
  return [
    text("name", { required: true }),
    choice("relationship", HR_RELATIONSHIPS, "relationships", true),
    text("phone", { type: "tel" }),
    text("isEmergencyContact", { type: "checkbox" }),
    text("isDependent", { type: "checkbox" }),
  ];
}
