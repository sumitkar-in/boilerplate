import type { TFunction } from "i18next";
import type { AdvancedTableColumn } from "@boilerplate/ui-common";
import type { Device, Enrolment } from "./api/devices";

export function enrolmentColumns(
  t: TFunction,
  devices: Device[],
): AdvancedTableColumn<Enrolment>[] {
  const column = (key: string, value: (r: Enrolment) => string) => ({
    key,
    title: t(`attendance.devices.${key}`),
    filterable: false,
    sortable: false,
    getValue: value,
  });
  return [
    column("deviceUser", (r) => r.deviceUser),
    column("employee", (r) => r.employeeName ?? t("attendance.devices.nobody")),
    column("device", (r) =>
      r.deviceId
        ? (devices.find((d) => d.id === r.deviceId)?.name ?? "")
        : t("attendance.devices.allDevices"),
    ),
    column("fromDate", (r) => r.fromDate),
    column("consentedOn", (r) => r.consentedOn ?? ""),
  ];
}
