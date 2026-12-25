import { useTranslation } from "react-i18next";
import type { SchemaFieldSpec } from "@boilerplate/ui-common";
import { addShift } from "../api/attendance";
import { toSegments } from "../minutes";
import { FormModal } from "./FormModal";

type Props = { onClose: () => void; onDone: () => void };

const NUMBERS = [
  "breakMinutes",
  "graceInMinutes",
  "graceOutMinutes",
  "overtimeAfterMinutes",
  "minStaff",
];

export function ShiftForm(props: Props) {
  const { t } = useTranslation();
  const field = (
    key: string,
    extra: Partial<SchemaFieldSpec> = {},
  ): SchemaFieldSpec => ({
    key,
    label: t(`attendance.fields.${key}`),
    ...extra,
  });
  const fields = [
    field("name", { required: true }),
    field("start", { required: true, placeholder: "HH:MM" }),
    field("end", { required: true, placeholder: "HH:MM" }),
    field("start2", { placeholder: "HH:MM" }),
    field("end2", { placeholder: "HH:MM" }),
    field("fullDayMinutes", { type: "number", required: true }),
    field("halfDayMinutes", { type: "number", required: true }),
    ...NUMBERS.map((key) => field(key, { type: "number" })),
    field("isFlexible", { type: "checkbox" }),
  ];

  const submit = (values: Record<string, unknown>) => {
    const { name, start, end, start2, end2, isFlexible, ...numbers } = values;
    const given = Object.entries(numbers)
      .filter(([, v]) => v !== "" && v !== undefined)
      .map(([k, v]) => [k, Number(v)]);
    return addShift({
      name,
      isFlexible: Boolean(isFlexible),
      segments: toSegments([
        [String(start ?? ""), String(end ?? "")],
        [String(start2 ?? ""), String(end2 ?? "")],
      ]),
      ...Object.fromEntries(given),
    });
  };

  return (
    <FormModal
      title={t("attendance.addShift")}
      fields={fields}
      onSubmit={submit}
      {...props}
    />
  );
}
