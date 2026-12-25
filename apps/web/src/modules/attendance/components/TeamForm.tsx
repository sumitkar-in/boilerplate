import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { assignmentTargets, lockMonth, startTracking } from "../api/attendance";
import { FormModal } from "./FormModal";

export type TeamFormKind = "punch" | "start" | "lock";

type Props = {
  kind: TeamFormKind;
  onPunch: (body: object) => Promise<unknown>;
  onClose: () => void;
  onDone: () => void;
};

export function TeamForm({ kind, onPunch, ...rest }: Props) {
  const { t } = useTranslation();
  const { data } = useAsyncData(assignmentTargets, t("attendance.failed"));
  const label = (key: string) => t(`attendance.fields.${key}`);

  if (kind === "lock")
    return (
      <FormModal
        title={t("attendance.lockMonth")}
        fields={[
          {
            key: "month",
            label: label("month"),
            required: true,
            placeholder: "YYYY-MM",
          },
          {
            key: "acceptMissingPunches",
            label: label("acceptMissingPunches"),
            type: "checkbox",
          },
          {
            key: "acceptUnpaidOvertime",
            label: label("acceptUnpaidOvertime"),
            type: "checkbox",
          },
        ]}
        onSubmit={(v) =>
          lockMonth(
            String(v.month),
            Boolean(v.acceptMissingPunches),
            Boolean(v.acceptUnpaidOvertime),
          )
        }
        {...rest}
      />
    );
  if (kind === "start")
    return (
      <FormModal
        title={t("attendance.startTracking")}
        fields={[
          {
            key: "trackingFrom",
            label: label("trackingFrom"),
            required: true,
            placeholder: "YYYY-MM-DD",
          },
        ]}
        onSubmit={(v) => startTracking(String(v.trackingFrom))}
        {...rest}
      />
    );
  return (
    <FormModal
      title={t("attendance.addPunch")}
      fields={[
        {
          key: "employeeId",
          label: label("employee"),
          type: "select",
          required: true,
          options: [
            { value: "", label: "" },
            ...(data?.employee ?? []).map((x) => ({
              value: x.id,
              label: x.name,
            })),
          ],
        },
        {
          key: "at",
          label: label("punchedAt"),
          required: true,
          placeholder: "YYYY-MM-DD HH:MM",
        },
        { key: "note", label: label("note") },
      ]}
      onSubmit={({ at, ...values }) =>
        // Typed on the administrator's own clock.
        onPunch({
          ...values,
          punchedAt: new Date(String(at).replace(" ", "T")).toISOString(),
        })
      }
      {...rest}
    />
  );
}
