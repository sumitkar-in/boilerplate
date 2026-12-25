import type { TFunction } from "i18next";
import type { SchemaFieldSpec } from "@boilerplate/ui-common";
import type { BackgroundKind } from "../api/background";

export function backgroundFields(
  kind: BackgroundKind,
  t: TFunction,
): SchemaFieldSpec[] {
  const f = (
    key: string,
    extra: Partial<SchemaFieldSpec> = {},
  ): SchemaFieldSpec => ({
    key,
    label: t(`people.background.${key}`),
    ...extra,
  });
  const required = { required: true };
  if (kind === "qualifications")
    return [
      f("qualification", required),
      f("institution", required),
      f("completedYear", { type: "number" }),
      f("grade"),
    ];
  if (kind === "experience")
    return [
      f("employer", required),
      f("title", required),
      f("fromDate", { required: true, placeholder: "YYYY-MM-DD" }),
      f("toDate", { placeholder: "YYYY-MM-DD" }),
      f("summary", { type: "textarea" }),
    ];
  return [f("note", { type: "textarea", required: true, maxLength: 2000 })];
}
