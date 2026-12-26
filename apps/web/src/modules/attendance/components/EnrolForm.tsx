import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { assignmentTargets } from "../api/attendance";
import { addEnrolment, type Device } from "../api/devices";
import { FormModal } from "./FormModal";

type Props = {
  devices: Device[];
  /** Set when enrolling a number that is waiting. */
  initial?: Record<string, string>;
  onClose: () => void;
  onDone: () => void;
};

export function EnrolForm({ devices, initial, ...rest }: Props) {
  const { t } = useTranslation();
  const { data } = useAsyncData(assignmentTargets, t("attendance.failed"));
  const label = (key: string) => t(`attendance.devices.${key}`);
  const blank = { value: "", label: "" };
  return (
    <FormModal
      title={label("enrol")}
      initial={initial}
      fields={[
        { key: "deviceUser", label: label("deviceUser"), required: true },
        {
          key: "deviceId",
          label: label("device"),
          type: "select",
          options: [
            { value: "", label: label("allDevices") },
            ...devices.map((d) => ({ value: d.id, label: d.name })),
          ],
        },
        {
          key: "employeeId",
          label: label("employee"),
          type: "select",
          options: [
            { ...blank, label: label("nobody") },
            ...(data?.employee ?? []).map((x) => ({
              value: x.id,
              label: x.name,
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
          key: "consentedOn",
          label: label("consentedOn"),
          placeholder: "YYYY-MM-DD",
        },
      ]}
      onSubmit={(values) =>
        // An empty choice means "not set", which the API expects to be left out.
        addEnrolment(
          Object.fromEntries(
            Object.entries(values).filter(([, v]) => v !== ""),
          ),
        )
      }
      {...rest}
    />
  );
}
