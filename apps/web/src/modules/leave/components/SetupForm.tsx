import {
  LEAVE_ACCRUAL_KINDS,
  LEAVE_UNITS_PER_DAY,
} from "@boilerplate/contracts";
import { useTranslation } from "react-i18next";
import { useAsyncData, type SchemaFieldSpec } from "@boilerplate/ui-common";
import {
  addHoliday,
  addPolicy,
  addType,
  encash,
  allEmployees,
  allocate,
  type LeaveType,
} from "../api/leave";
import { FormModal } from "./FormModal";

export type SetupFormKind =
  "addType" | "addHoliday" | "allocate" | "addPolicy" | "encash";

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

  const number = (key: string, required = false): SchemaFieldSpec => ({
    key,
    label: label(key),
    type: "number",
    required,
  });
  const select = (
    key: string,
    title: string,
    rows: { value: string; label: string }[],
  ): SchemaFieldSpec => ({
    key,
    label: title,
    type: "select",
    required: true,
    options: rows,
  });

  const fields: Record<SetupFormKind, SchemaFieldSpec[]> = {
    addType: [
      { key: "name", label: label("name"), required: true },
      check("isPaid"),
      check("allowNegative"),
      check("countNonWorking"),
      check("allowHours"),
      check("isCompOff"),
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
      select("employeeId", t("leave.employee"), options(employees ?? [])),
      select("leaveTypeId", t("leave.type"), options(types)),
      { ...number("leaveYear", true), label: label("year") },
      number("days", true),
      { key: "note", label: label("note") },
    ],
    addPolicy: [
      select("leaveTypeId", t("leave.type"), options(types)),
      {
        key: "effectiveFrom",
        label: label("effectiveFrom"),
        required: true,
        placeholder: "YYYY-MM-DD",
      },
      select(
        "accrual",
        label("accrual"),
        LEAVE_ACCRUAL_KINDS.map((k) => ({ value: k, label: label(k) })),
      ),
      number("annualDays", true),
      number("carryForwardDays"),
      number("carryForwardExpiryMonths"),
      number("encashDays"),
    ],
    encash: [
      select("employeeId", t("leave.employee"), options(employees ?? [])),
      select("leaveTypeId", t("leave.type"), options(types)),
      { ...number("leaveYear", true), label: label("year") },
      { ...number("days", true), label: label("encashedDays") },
      { key: "note", label: label("note") },
    ],
  };
  // Entered in days; stored in leave units.
  const units = (days: unknown) =>
    Math.round(Number(days ?? 0) * LEAVE_UNITS_PER_DAY);
  const submit = {
    addType,
    addHoliday,
    allocate: ({ days, ...rest }: Record<string, unknown>) =>
      allocate({ ...rest, units: units(days) }),
    encash: ({ days, ...rest }: Record<string, unknown>) =>
      encash({ ...rest, units: units(days) }),
    addPolicy: ({
      annualDays,
      carryForwardDays,
      encashDays,
      carryForwardExpiryMonths,
      ...rest
    }: Record<string, unknown>) =>
      addPolicy({
        ...rest,
        annualUnits: units(annualDays),
        carryForwardMaxUnits: units(carryForwardDays),
        encashMaxUnits: units(encashDays),
        carryForwardExpiryMonths: carryForwardExpiryMonths || undefined,
      }),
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
