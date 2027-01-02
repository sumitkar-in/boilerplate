import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useToast } from "@boilerplate/ui-common";
import { addGeofence, captureRules, updateSettings } from "../api/attendance";
import { DoorCode } from "./DoorCode";
import { FormModal } from "./FormModal";

/** Where punches may come from: networks, work locations and the code shown at the door. */
export function CaptureSettings() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [form, setForm] = useState<"rules" | "fence" | null>(null);
  const [current, setCurrent] = useState<Record<string, string>>({});
  const label = (key: string) => t(`attendance.fields.${key}`);
  const text = (key: string, type?: "number" | "checkbox") => ({
    key,
    label: label(key),
    type,
  });

  // Saving sends every field, so the form must start from what is in force.
  async function openRules() {
    try {
      const rules = await captureRules();
      setCurrent({
        allowedIps: rules.allowedIps.join(", "),
        locationCapture: String(rules.locationCapture),
        geofenceRequired: String(rules.geofenceRequired),
        locationRetentionDays: String(rules.locationRetentionDays),
        deviceCapture: String(rules.deviceCapture),
        duplicatePunchSeconds: String(rules.duplicatePunchSeconds),
      });
      setForm("rules");
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("attendance.failed"),
        "error",
      );
    }
  }

  return (
    <div className="mb-3 flex max-md:flex-wrap items-center gap-2">
      <Button size="sm" onClick={() => void openRules()}>
        {t("attendance.captureRules")}
      </Button>
      <Button size="sm" onClick={() => setForm("fence")}>
        {t("attendance.addLocation")}
      </Button>
      <DoorCode />
      {form === "rules" && (
        <FormModal
          title={t("attendance.captureRules")}
          initial={current}
          fields={[
            text("allowedIps"),
            text("locationCapture", "checkbox"),
            text("geofenceRequired", "checkbox"),
            text("locationRetentionDays", "number"),
            text("deviceCapture", "checkbox"),
            text("duplicatePunchSeconds", "number"),
          ]}
          onSubmit={(v) =>
            updateSettings({
              deviceCapture: Boolean(v.deviceCapture),
              duplicatePunchSeconds:
                v.duplicatePunchSeconds === "" ||
                v.duplicatePunchSeconds === undefined
                  ? undefined
                  : Number(v.duplicatePunchSeconds),
              allowedIps: String(v.allowedIps ?? "")
                .split(",")
                .map((x) => x.trim())
                .filter(Boolean),
              locationCapture: Boolean(v.locationCapture),
              geofenceRequired: Boolean(v.geofenceRequired),
              locationRetentionDays: v.locationRetentionDays
                ? Number(v.locationRetentionDays)
                : undefined,
            })
          }
          onClose={() => setForm(null)}
          onDone={() => undefined}
        />
      )}
      {form === "fence" && (
        <FormModal
          title={t("attendance.addLocation")}
          fields={[
            text("name"),
            text("latitude", "number"),
            text("longitude", "number"),
            text("radiusMetres", "number"),
          ]}
          onSubmit={(v) =>
            addGeofence({
              name: v.name,
              latitude: Number(v.latitude),
              longitude: Number(v.longitude),
              radiusMetres: Number(v.radiusMetres),
            })
          }
          onClose={() => setForm(null)}
          onDone={() => undefined}
        />
      )}
    </div>
  );
}
