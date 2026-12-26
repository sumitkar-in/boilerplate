import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ATTENDANCE_DEVICE_LIMITS } from "@boilerplate/contracts";
import { useToast } from "@boilerplate/ui-common";
import { importStatus, uploadLog, type ImportStatus } from "../api/devices";

const POLL_MS = 1500;
const POLLS = 80;

/** Uploads a terminal's exported log; the worker reads it, so the result is polled for. */
export function DeviceUpload({
  deviceId,
  onDone,
}: {
  deviceId: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<ImportStatus>();
  const failed = t("attendance.failed");

  async function upload(file: File) {
    if (file.size > ATTENDANCE_DEVICE_LIMITS.fileBytes)
      return showToast(t("attendance.devices.tooLarge"), "error");
    setBusy(true);
    setStatus(undefined);
    try {
      const { jobId } = await uploadLog(deviceId, await file.text());
      for (let i = 0; i < POLLS; i += 1) {
        await new Promise((next) => setTimeout(next, POLL_MS));
        const now = await importStatus(jobId);
        setStatus(now);
        if (now.state === "completed" || now.state === "failed") break;
      }
      onDone();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="flex items-center gap-2">
      <label>
        {t("attendance.devices.upload")}{" "}
        <input
          type="file"
          accept=".dat,.txt,.csv"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void upload(file);
          }}
        />
      </label>
      <span role="status">
        {busy && !status?.result && t("attendance.devices.reading")}
        {status?.error}
        {status?.result &&
          t("attendance.devices.imported", {
            ...status.result,
            bad: status.result.badLines.length,
          })}
      </span>
    </span>
  );
}
