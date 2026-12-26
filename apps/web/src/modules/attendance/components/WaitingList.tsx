import { useTranslation } from "react-i18next";
import { Button } from "@boilerplate/ui-common";
import type { Waiting } from "../api/devices";

type Props = {
  rows: Waiting[];
  onEnrol: (initial: Record<string, string>) => void;
  onApply: (deviceId: string) => void;
};

/** Numbers a terminal read that match nobody yet. */
export function WaitingList({ rows, onEnrol, onApply }: Props) {
  const { t } = useTranslation();
  if (!rows.length) return null;
  return (
    <>
      <h3>{t("attendance.devices.waiting")}</h3>
      <ul>
        {rows.map((r) => (
          <li
            key={`${r.deviceId}:${r.deviceUser}`}
            className="flex items-center gap-2"
          >
            <span>{t("attendance.devices.waitingRow", { ...r })}</span>
            <Button
              size="sm"
              onClick={() =>
                onEnrol({ deviceUser: r.deviceUser, deviceId: r.deviceId })
              }
            >
              {t("attendance.devices.enrol")}
            </Button>
            <Button size="sm" onClick={() => onApply(r.deviceId)}>
              {t("attendance.devices.apply")}
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}
