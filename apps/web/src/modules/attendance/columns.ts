import type { TFunction } from "i18next";
import type { AdvancedTableColumn } from "@boilerplate/ui-common";
import type { Day, SummaryRow } from "./api/attendance";

const clock = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "–";
const hours = (minutes: number) =>
  `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;

/** Sorting and filtering are the server's job, so the columns offer neither. */
const column = <T>(
  key: string,
  title: string,
  getValue: (row: T) => string,
): AdvancedTableColumn<T> => ({
  key,
  title,
  getValue,
  sortable: false,
  filterable: false,
});

export function dayColumns(t: TFunction): AdvancedTableColumn<Day>[] {
  const title = (c: string) => t(`attendance.columns.${c}`);
  return [
    column(
      "employee",
      t("attendance.fields.employee"),
      (d) => d.employeeName ?? "",
    ),
    column("date", title("date"), (d) => d.workDate),
    column("status", title("status"), (d) =>
      t(`attendance.statuses.${d.status}`),
    ),
    column("in", title("in"), (d) => clock(d.firstIn)),
    column("out", title("out"), (d) => clock(d.lastOut)),
    column("worked", title("worked"), (d) => hours(d.workedMinutes)),
    column("late", title("late"), (d) => hours(d.lateMinutes)),
    column("overtime", title("overtime"), (d) => hours(d.overtimeMinutes)),
  ];
}

const COUNTS = ["present", "halfDay", "absent", "leave", "lateDays"] as const;

export function summaryColumns(
  t: TFunction,
): AdvancedTableColumn<SummaryRow>[] {
  return [
    column("employee", t("attendance.fields.employee"), (r) => r.employeeName),
    ...COUNTS.map((k) =>
      column<SummaryRow>(k, t(`attendance.summary.${k}`), (r) => String(r[k])),
    ),
    column("overtime", t("attendance.columns.overtime"), (r) =>
      hours(r.overtimeMinutes),
    ),
  ];
}
