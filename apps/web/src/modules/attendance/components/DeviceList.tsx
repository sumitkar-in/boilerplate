import { useTranslation } from "react-i18next";
import { Button } from "@boilerplate/ui-common";
import type { Device } from "../api/devices";
import { DeviceUpload } from "./DeviceUpload";

type Props = {
  devices: Device[];
  onEdit: (device: Device) => void;
  onUploaded: () => void;
};

export function DeviceList({ devices, onEdit, onUploaded }: Props) {
  const { t } = useTranslation();
  return (
    <>
      <h3>{t("attendance.devices.title")}</h3>
      {!devices.length && <p>{t("attendance.devices.none")}</p>}
      <ul>
        {devices.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-2">
            <span>
              {d.name} · {d.serial} · {t(`attendance.devices.kinds.${d.kind}`)}{" "}
              · {d.timeZone} ·{" "}
              {d.lastSeenAt
                ? t("attendance.devices.lastSeen", {
                    at: new Date(d.lastSeenAt).toLocaleString(),
                  })
                : t("attendance.devices.neverSeen")}
            </span>
            {!d.isActive && <span>{t("attendance.devices.off")}</span>}
            <Button size="sm" onClick={() => onEdit(d)}>
              {t("attendance.devices.edit")}
            </Button>
            <DeviceUpload deviceId={d.id} onDone={onUploaded} />
          </li>
        ))}
      </ul>
    </>
  );
}
