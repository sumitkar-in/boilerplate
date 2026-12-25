import { useTranslation } from "react-i18next";
import type { SchemaFieldSpec } from "@boilerplate/ui-common";
import {
  addRotation,
  generateRoster,
  setRoster,
  type Named,
} from "../api/attendance";
import { FormModal } from "./FormModal";

export type RosterFormKind = "set" | "generate" | "rotation";

type Props = {
  kind: RosterFormKind;
  people: Named[];
  shifts: Named[];
  rotations: Named[];
  onClose: () => void;
  onDone: () => void;
};

export function RosterForm(props: Props) {
  const { kind, people, shifts, rotations, ...rest } = props;
  const { t } = useTranslation();
  const label = (key: string) => t(`attendance.fields.${key}`);
  const select = (key: string, list: Named[]): SchemaFieldSpec => ({
    key,
    label: label(key),
    type: "select",
    options: [
      { value: "", label: "" },
      ...list.map((x) => ({ value: x.id, label: x.name })),
    ],
  });
  const date = (key: string): SchemaFieldSpec => ({
    key,
    label: label(key),
    required: true,
    placeholder: "YYYY-MM-DD",
  });
  // "everyone" when no one person is chosen.
  const ids = (one: unknown) => (one ? [String(one)] : people.map((p) => p.id));
  const range = [select("employee", people), date("from"), date("to")];

  const forms: Record<
    RosterFormKind,
    [SchemaFieldSpec[], (v: Record<string, unknown>) => Promise<unknown>]
  > = {
    set: [
      [...range, select("shift", shifts)],
      (v) =>
        setRoster({
          employeeIds: ids(v.employee),
          from: v.from,
          to: v.to,
          shiftId: v.shift || undefined,
        }),
    ],
    generate: [
      [
        ...range,
        { ...select("rotation", rotations), required: true },
        { key: "stagger", label: label("stagger"), type: "number" },
      ],
      (v) =>
        generateRoster({
          employeeIds: ids(v.employee),
          from: v.from,
          to: v.to,
          rotationId: v.rotation,
          stagger: v.stagger ? Number(v.stagger) : undefined,
        }),
    ],
    rotation: [
      [
        { key: "name", label: label("name"), required: true },
        { key: "cycle", label: label("cycle"), required: true },
      ],
      (v) =>
        addRotation({
          name: v.name,
          // Shift names in order, "off" for a day off.
          pattern: String(v.cycle)
            .split(",")
            .map((part) => part.trim())
            .map((part) =>
              part.toLowerCase() === "off"
                ? null
                : (shifts.find((s) => s.name === part)?.id ?? part),
            ),
        }),
    ],
  };
  const [fields, submit] = forms[kind];

  return (
    <FormModal
      title={t(`attendance.rosterForms.${kind}`)}
      fields={fields}
      onSubmit={submit}
      {...rest}
    />
  );
}
