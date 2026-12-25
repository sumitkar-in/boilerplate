import type { TFunction } from "i18next";
import type { Named } from "./api/attendance";

export type Targets = Record<"employee" | "department" | "branch", Named[]>;

const KINDS = ["employee", "department", "branch"] as const;

/** One list of everything a shift can go to, valued `kind:id`. */
export function targetOptions(targets: Targets, t: TFunction) {
  return [
    { value: "default", label: t("attendance.kinds.default") },
    ...KINDS.flatMap((kind) =>
      targets[kind].map((x) => ({
        value: `${kind}:${x.id}`,
        label: `${t(`attendance.kinds.${kind}`)}: ${x.name}`,
      })),
    ),
  ];
}

export function targetName(
  targets: Targets,
  t: TFunction,
  type: string,
  id: string | null,
) {
  const value = id ? `${type}:${id}` : type;
  return targetOptions(targets, t).find((o) => o.value === value)?.label ?? "";
}
