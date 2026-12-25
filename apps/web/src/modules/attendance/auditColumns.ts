import type { TFunction } from "i18next";
import type { AdvancedTableColumn } from "@boilerplate/ui-common";
import type { AuditPunch, FieldCheckin, PeriodEvent } from "./api/attendance";

const column = <T>(
  key: string,
  title: string,
  getValue: (row: T) => string,
): AdvancedTableColumn<T> => ({
  key,
  title,
  getValue,
  filterable: false,
  sortable: false,
});

const when = (iso: string) => new Date(iso).toLocaleString();

export const punchColumns = (t: TFunction) => [
  column<AuditPunch>(
    "who",
    t("attendance.audit.employee"),
    (r) => r.employeeName,
  ),
  column<AuditPunch>("at", t("attendance.audit.at"), (r) => when(r.punchedAt)),
  column<AuditPunch>("source", t("attendance.audit.source"), (r) =>
    t(`attendance.audit.sources.${r.source}`, r.source),
  ),
  column<AuditPunch>("by", t("attendance.audit.by"), (r) => r.enteredBy ?? ""),
  column<AuditPunch>("note", t("attendance.audit.note"), (r) => r.note ?? ""),
];

export const eventColumns = (t: TFunction) => [
  column<PeriodEvent>("month", t("attendance.audit.month"), (r) => r.month),
  column<PeriodEvent>("action", t("attendance.audit.action"), (r) =>
    t(`attendance.audit.actions.${r.action}`),
  ),
  column<PeriodEvent>("at", t("attendance.audit.at"), (r) => when(r.createdAt)),
  column<PeriodEvent>("by", t("attendance.audit.by"), (r) => r.by ?? ""),
  column<PeriodEvent>(
    "reason",
    t("attendance.audit.reason"),
    (r) => r.reason ?? "",
  ),
];

type Checkin = FieldCheckin & { employeeName: string };

export const checkinColumns = (t: TFunction) => [
  column<Checkin>("who", t("attendance.audit.employee"), (r) => r.employeeName),
  column<Checkin>("at", t("attendance.audit.at"), (r) => when(r.checkedAt)),
  column<Checkin>(
    "place",
    t("attendance.field.place"),
    (r) => `${r.latitude.toFixed(5)}, ${r.longitude.toFixed(5)}`,
  ),
  column<Checkin>("note", t("attendance.audit.note"), (r) => r.note ?? ""),
];
