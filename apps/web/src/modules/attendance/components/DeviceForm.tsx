import { useTranslation } from "react-i18next";
import { ATTENDANCE_DEVICE_KINDS } from "@boilerplate/contracts";
import { addDevice } from "../api/devices";
import { FormModal } from "./FormModal";

type Props = { onClose: () => void; onDone: () => void };

export function DeviceForm(props: Props) {
  const { t } = useTranslation();
  const label = (key: string) => t(`attendance.devices.${key}`);
  return (
    <FormModal
      title={label("add")}
      initial={{ timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }}
      fields={[
        { key: "name", label: label("name"), required: true },
        { key: "serial", label: label("serial"), required: true },
        {
          key: "kind",
          label: label("kind"),
          type: "select",
          required: true,
          options: [
            { value: "", label: "" },
            ...ATTENDANCE_DEVICE_KINDS.map((k) => ({
              value: k,
              label: t(`attendance.devices.kinds.${k}`),
            })),
          ],
        },
        { key: "timeZone", label: label("timeZone"), required: true },
      ]}
      onSubmit={(v) => addDevice(v)}
      {...props}
    />
  );
}
