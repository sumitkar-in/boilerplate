import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ATTENDANCE_REQUEST_KINDS } from "@boilerplate/contracts";
import { Button, useAsyncData } from "@boilerplate/ui-common";
import {
  applyRequest,
  colleagues,
  listShifts,
  myRequests,
} from "../api/attendance";
import { toInstant } from "../minutes";
import { FormModal } from "./FormModal";

/** Ask for a correction or a day away from the office, and see where it stands. */
export function RequestPanel() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { data, reload } = useAsyncData(myRequests, t("attendance.failed"));
  const shifts = useAsyncData(listShifts, t("attendance.failed"));
  const people = useAsyncData(colleagues, t("attendance.failed"));
  const choices = (list: { id: string; name: string }[] | null | undefined) => [
    { value: "", label: "" },
    ...(list ?? []).map((x) => ({ value: x.id, label: x.name })),
  ];
  const label = (key: string) => t(`attendance.fields.${key}`);

  return (
    <section className="mb-3">
      <Button size="sm" onClick={() => setOpen(true)}>
        {t("attendance.request")}
      </Button>
      <ul>
        {data?.slice(0, 5).map((r) => (
          <li key={r.id}>
            {t(`attendance.requestKinds.${r.kind}`)} · {r.fromDate}
            {r.toDate !== r.fromDate && ` – ${r.toDate}`} ·{" "}
            {t(`attendance.requestStatuses.${r.status}`)}
          </li>
        ))}
      </ul>
      {open && (
        <FormModal
          title={t("attendance.request")}
          fields={[
            {
              key: "kind",
              label: label("kind"),
              type: "select",
              required: true,
              // A blank first entry, so what is shown is what the form holds.
              options: [
                { value: "", label: "" },
                ...ATTENDANCE_REQUEST_KINDS.map((k) => ({
                  value: k,
                  label: t(`attendance.requestKinds.${k}`),
                })),
              ],
            },
            {
              key: "fromDate",
              label: label("fromDate"),
              required: true,
              placeholder: "YYYY-MM-DD",
            },
            {
              key: "toDate",
              label: label("toDate"),
              placeholder: "YYYY-MM-DD",
            },
            {
              key: "shiftId",
              label: label("newShift"),
              type: "select",
              options: choices(shifts.data),
            },
            {
              key: "withEmployeeId",
              label: label("colleague"),
              type: "select",
              options: choices(people.data),
            },
            { key: "minutes", label: label("minutes"), type: "number" },
            { key: "in", label: label("in"), placeholder: "HH:MM" },
            { key: "out", label: label("out"), placeholder: "HH:MM" },
            {
              key: "reason",
              label: label("reason"),
              type: "textarea",
              required: true,
            },
          ]}
          onSubmit={(v) =>
            applyRequest({
              kind: v.kind,
              fromDate: v.fromDate,
              toDate: v.toDate || undefined,
              inAt: toInstant(v.fromDate, v.in),
              outAt: toInstant(v.fromDate, v.out, v.in),
              reason: v.reason,
              shiftId: v.shiftId || undefined,
              minutes: v.minutes ? Number(v.minutes) : undefined,
              withEmployeeId: v.withEmployeeId || undefined,
            })
          }
          onClose={() => setOpen(false)}
          onDone={() => void reload()}
        />
      )}
    </section>
  );
}
