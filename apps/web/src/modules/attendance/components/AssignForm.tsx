import { useTranslation } from "react-i18next";
import { assignShift, type Named, type Shift } from "../api/attendance";
import type { Targets } from "../targets";
import { targetOptions } from "../targets";
import { FormModal } from "./FormModal";

type Props = {
  shifts: Shift[];
  targets: Targets;
  onClose: () => void;
  onDone: () => void;
};

export function AssignForm({ shifts, targets, ...rest }: Props) {
  const { t } = useTranslation();
  const label = (key: string) => t(`attendance.fields.${key}`);
  const blank = { value: "", label: "" };
  const option = (x: Named) => ({ value: x.id, label: x.name });

  return (
    <FormModal
      title={t("attendance.assign")}
      fields={[
        {
          key: "shiftId",
          label: label("shift"),
          type: "select",
          required: true,
          options: [blank, ...shifts.map(option)],
        },
        {
          key: "target",
          label: label("target"),
          type: "select",
          required: true,
          options: [blank, ...targetOptions(targets, t)],
        },
        {
          key: "fromDate",
          label: label("fromDate"),
          required: true,
          placeholder: "YYYY-MM-DD",
        },
        { key: "toDate", label: label("toDate"), placeholder: "YYYY-MM-DD" },
      ]}
      onSubmit={({ target, toDate, ...values }) => {
        const [targetType, targetId] = String(target).split(":");
        return assignShift({
          ...values,
          targetType,
          targetId: targetId || undefined,
          toDate: toDate || undefined,
        });
      }}
      {...rest}
    />
  );
}
