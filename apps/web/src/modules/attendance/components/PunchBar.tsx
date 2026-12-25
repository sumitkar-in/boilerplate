import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LogIn } from "lucide-react";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { myConsent, punchNow, setConsent } from "../api/attendance";
import { currentPosition } from "../location";

/** Punch in or out, with the code from the door and location sharing if the person chose it. */
export function PunchBar({ onPunched }: { onPunched: () => void }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  // A scanned QR link carries the code; it is read once and taken out of the address.
  const [code, setCode] = useState(() => {
    const scanned = new URLSearchParams(location.hash.slice(1)).get("punch");
    if (scanned)
      history.replaceState(null, "", location.pathname + location.search);
    return scanned ?? "";
  });
  const failed = t("attendance.failed");
  const consent = useAsyncData(myConsent, failed);
  const sharing = !!consent.data?.consented;

  async function run(work: () => Promise<unknown>, done: string) {
    try {
      await work();
      showToast(done, "success");
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  const punch = () =>
    run(async () => {
      const place = sharing ? await currentPosition() : {};
      await punchNow({ ...place, ...(code && { source: "qr", code }) });
      setCode("");
      onPunched();
    }, t("attendance.punched"));

  return (
    <>
      <Button variant="primary" onClick={() => void punch()}>
        <LogIn size={14} aria-hidden="true" />
        {t("attendance.punch")}
      </Button>
      <input
        className="ui-input"
        aria-label={t("attendance.doorCode")}
        placeholder={t("attendance.doorCode")}
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />
      <label className="flex items-center gap-1">
        <input
          type="checkbox"
          checked={sharing}
          onChange={(e) =>
            void run(async () => {
              await setConsent(e.target.checked);
              await consent.reload();
            }, t("attendance.saved"))
          }
        />
        {t("attendance.shareLocation")}
      </label>
    </>
  );
}
