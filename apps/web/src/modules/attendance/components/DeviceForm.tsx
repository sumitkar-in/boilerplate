import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { ATTENDANCE_DEVICE_KINDS } from "@boilerplate/contracts";
import { assignmentTargets } from "../api/attendance";
import { addDevice, updateDevice, type Device } from "../api/devices";
import { FormModal } from "./FormModal";

type Props = { device?: Device; onClose: () => void; onDone: () => void };

export function DeviceForm({ device, ...props }: Props) {
  const { t } = useTranslation();
  const label = (key: string) => t(`attendance.devices.${key}`);
  const { data } = useAsyncData(assignmentTargets, t("attendance.failed"));
  // The form reads its starting values once, so wait for the branch choices.
  if (!data) return null;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <FormModal
      title={device ? label("edit") : label("add")}
      initial={{
        name: device?.name ?? "",
        serial: device?.serial ?? "",
        kind: device?.kind ?? "",
        branchId: device?.branchId ?? "",
        timeZone: device?.timeZone ?? zone,
        isActive: String(device?.isActive ?? true),
      }}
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
        {
          key: "branchId",
          label: label("branch"),
          type: "select",
          options: [
            { value: "", label: label("noBranch") },
            ...data.branch.map((b) => ({ value: b.id, label: b.name })),
          ],
        },
        { key: "isActive", label: label("active"), type: "checkbox" },
      ]}
      onSubmit={(v) => {
        const body = {
          ...v,
          branchId: v.branchId || undefined,
          isActive: Boolean(v.isActive),
        };
        return device ? updateDevice(device.id, body) : addDevice(body);
      }}
      {...props}
    />
  );
}
