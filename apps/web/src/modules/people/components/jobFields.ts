import type { TFunction } from "i18next";
import type { SchemaFieldSpec } from "@boilerplate/ui-common";
import { HR_JOB_CHANGE_KINDS } from "@boilerplate/contracts";
import { PLACEMENT_KEYS, type PlacementOptions } from "./usePlacementOptions";

export type JobForm = "change" | "suspension" | "end";

const DATE = "YYYY-MM-DD";

export function jobFields(
  form: JobForm,
  options: PlacementOptions | null,
  t: TFunction,
): SchemaFieldSpec[] {
  const f = (
    key: string,
    extra: Partial<SchemaFieldSpec> = {},
  ): SchemaFieldSpec => ({ key, label: t(`people.job.${key}`), ...extra });
  const date = (key: string, required = true) =>
    f(key, { required, placeholder: DATE });
  if (form === "end") return [date("toDate")];
  if (form === "suspension")
    return [
      date("fromDate"),
      date("toDate", false),
      f("reason", { type: "textarea", required: true, maxLength: 500 }),
    ];
  const blank = { value: "", label: t("people.job.unchanged") };
  return [
    f("kind", {
      type: "select",
      required: true,
      options: [
        { value: "", label: t("people.masters.none") },
        ...HR_JOB_CHANGE_KINDS.map((value) => ({
          value,
          label: t(`people.history.events.${value}`),
        })),
      ],
    }),
    date("effectiveDate"),
    ...PLACEMENT_KEYS.map((key) =>
      f(key, {
        label: t(`people.job.fields.${key}`),
        type: "select",
        options: [
          blank,
          ...(options?.[key] ?? []).map((o) => ({
            value: o.id,
            label: o.name,
          })),
        ],
      }),
    ),
    f("reason", { type: "textarea", maxLength: 500 }),
  ];
}
