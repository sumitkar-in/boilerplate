import { useState } from "react";
import { useTranslation } from "react-i18next";
import { MapPin } from "lucide-react";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { checkIn, myCheckins } from "../api/attendance";
import { currentPosition } from "../location";

/** Shown on a day of approved outdoor duty: sends where you are, only when pressed. */
export function FieldCheckin() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const failed = t("attendance.failed");
  const { data, reload } = useAsyncData(myCheckins, failed);
  if (!data || data.blocked === "duty" || data.blocked === "off") return null;

  async function send() {
    setBusy(true);
    try {
      const place = await currentPosition();
      if (place.latitude === undefined)
        throw new Error(t("attendance.field.noPosition"));
      await checkIn(place);
      showToast(t("attendance.saved"), "success");
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-3">
      <Button
        size="sm"
        disabled={busy || data.blocked === "consent"}
        onClick={() => void send()}
      >
        <MapPin size={14} aria-hidden="true" />
        {t("attendance.field.checkIn")}
      </Button>
      {data.blocked === "consent" && <p>{t("attendance.field.consent")}</p>}
      {data.rows[0] && (
        <p>
          {t("attendance.field.last", {
            at: new Date(data.rows[0].checkedAt).toLocaleString(),
          })}
        </p>
      )}
    </div>
  );
}
