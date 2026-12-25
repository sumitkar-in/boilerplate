import { LEAVE_UNITS_PER_DAY } from "@boilerplate/contracts";
import { useTranslation } from "react-i18next";
import { useAsyncData, type SchemaFieldSpec } from "@boilerplate/ui-common";
import {
  addHoliday,
  addType,
  allEmployees,
  allocate,
  type LeaveType,
} from "../api/leave";
import { FormModal } from "./FormModal";

export type SetupFormKind = "addType" | "addHoliday" | "allocate";

type Props = {
  kind: SetupFormKind;
  types: LeaveType[];
  onClose: () => void;
  onDone: () => void;
};

const options = (rows: { id: string; name: string }[]) => [
  { value: "", label: "" },
  ...rows.map((r) => ({ value: r.id, label: r.name })),
];

export function SetupForm({ kind, types, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const { data: employees } = useAsyncData(
    allEmployees,
    t("leave.loadFailed"),
  );
  const label = (key: string) => t(`leave.setup.${key}`);
  const check = (key: string): SchemaFieldSpec => ({
    key,
    label: label(key),
    type: "checkbox",
  });

  const fields: Record<SetupFormKind, SchemaFieldSpec[]> = {
    addType: [
      { key: "name", label: label("name"), required: true },
      check("isPaid"),
      check("allowNegative"),
      check("countNonWorking"),
    ],
    addHoliday: [
      {
        key: "holidayDate",
        label: label("holidayDate"),
        required: true,
        placeholder: "YYYY-MM-DD",
      },
      { key: "name", label: label("name"), required: true },
      check("isOptional"),
    ],
    allocate: [
      {
        key: "employeeId",
        label: t("leave.employee"),
        type: "select",
        required: true,
        options: options(employees ?? []),
      },
      {
        key: "leaveTypeId",
        label: t("leave.type"),
        type: "select",
        required: true,
        options: options(types),
      },
      {
        key: "leaveYear",
        label: label("year"),
        type: "number",
        required: true,
      },
      { key: "days", label: label("days"), type: "number", required: true },
      { key: "note", label: label("note") },
    ],
  };
  const submit = {
    addType,
    addHoliday,
    // Entered in days; stored in leave units.
    allocate: ({ days, ...rest }: Record<string, unknown>) =>
      allocate({ ...rest, units: Math.round(Number(days) * LEAVE_UNITS_PER_DAY) }),
  };

  return (
    <FormModal
      title={label(kind)}
      fields={fields[kind]}
      initial={kind === "addType" ? { isPaid: "true" } : undefined}
      onSubmit={submit[kind]}
      onClose={onClose}
      onDone={onDone}
    />
  );
}
