import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  StatusPill,
  type AdvancedTableColumn,
  type StatusTone,
} from "@boilerplate/ui-common";
import type { VisitorStatus } from "@boilerplate/contracts";
import type { Visitor } from "../api";

const TONES: Record<VisitorStatus, StatusTone> = {
  expected: "info",
  checked_in: "success",
  checked_out: "neutral",
  cancelled: "danger",
};

const when = (value: string | null) =>
  value ? new Date(value).toLocaleString() : "";

export function useVisitorColumns(): AdvancedTableColumn<Visitor>[] {
  const { t } = useTranslation();
  return useMemo(() => {
    const column = (
      key: string,
      label: string,
      getValue: (row: Visitor) => string,
    ): AdvancedTableColumn<Visitor> => ({
      key,
      title: t(`visitors.fields.${label}`),
      filterable: false,
      getValue,
    });
    return [
      {
        ...column("name", "name", (r) => r.name),
        render: (r) => <strong>{r.name}</strong>,
      },
      column("phone", "phone", (r) => r.phone),
      column("company", "company", (r) => r.company ?? ""),
      column("hostName", "host", (r) => r.hostName ?? ""),
      {
        ...column("status", "status", (r) => r.status),
        render: (r) => (
          <StatusPill
            tone={TONES[r.status]}
            label={t(`visitors.status.${r.status}`)}
          />
        ),
      },
      column("badgeNumber", "badge", (r) => r.badgeNumber ?? ""),
      column("expectedAt", "expectedAt", (r) => when(r.expectedAt)),
      column("entryTime", "entryTime", (r) => when(r.entryTime)),
      column("exitTime", "exitTime", (r) => when(r.exitTime)),
    ];
  }, [t]);
}
