import {
  HR_ADDRESS_KINDS,
  HR_GENDERS,
  HR_IDENTIFIER_KINDS,
  HR_MARITAL_STATUSES,
  HR_RELATIONSHIPS,
} from "@boilerplate/contracts";
import {
  addMyRelation,
  requestNumber,
  saveMyAddress,
  saveMyPersonal,
} from "../api/onboarding";
import { choice, field } from "./fields";
import type { FormSpec } from "./FormModal";

type T = (key: string) => string;
const label = (t: T, key: string) => t(`onboarding.fields.${key}`);

export const personalForm = (
  t: T,
  current: Record<string, string | null> | null,
): FormSpec => ({
  title: t("onboarding.mine.personal"),
  initial: Object.fromEntries(
    Object.entries(current ?? {}).map(([k, v]) => [k, v ?? ""]),
  ),
  fields: [
    field("dateOfBirth", label(t, "dateOfBirth"), {
      placeholder: "YYYY-MM-DD",
    }),
    choice(
      t,
      "gender",
      label(t, "gender"),
      HR_GENDERS,
      "people.personal.genders",
    ),
    choice(
      t,
      "maritalStatus",
      label(t, "maritalStatus"),
      HR_MARITAL_STATUSES,
      "people.personal.maritalStatuses",
    ),
    field("personalEmail", label(t, "personalEmail"), { type: "email" }),
  ].map((f) => ({ ...f, required: false })),
  submit: saveMyPersonal,
});

export const addressForm = (t: T): FormSpec => ({
  title: t("onboarding.mine.address"),
  fields: [
    choice(
      t,
      "kind",
      label(t, "addressKind"),
      HR_ADDRESS_KINDS,
      "onboarding.addressKinds",
    ),
    field("line1", label(t, "line1"), { required: true }),
    field("line2", label(t, "line2")),
    field("city", label(t, "city"), { required: true }),
    field("state", label(t, "state")),
    field("postalCode", label(t, "postalCode")),
    field("country", label(t, "country"), { required: true, maxLength: 2 }),
  ],
  submit: saveMyAddress,
});

export const relationForm = (t: T): FormSpec => ({
  title: t("onboarding.mine.contact"),
  fields: [
    field("name", label(t, "name"), { required: true }),
    choice(
      t,
      "relationship",
      label(t, "relationship"),
      HR_RELATIONSHIPS,
      "onboarding.relationships",
    ),
    field("phone", label(t, "phone"), { type: "tel" }),
    field("isEmergencyContact", label(t, "isEmergencyContact"), {
      type: "checkbox",
    }),
  ],
  submit: addMyRelation,
});

export const numberForm = (t: T): FormSpec => ({
  title: t("onboarding.mine.addNumber"),
  fields: [
    choice(
      t,
      "kind",
      label(t, "numberKind"),
      HR_IDENTIFIER_KINDS,
      "onboarding.numberKinds",
    ),
    field("value", label(t, "number"), { required: true }),
  ],
  submit: requestNumber,
});
