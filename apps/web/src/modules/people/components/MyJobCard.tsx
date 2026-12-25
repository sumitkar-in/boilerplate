import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, useToast } from "@boilerplate/ui-common";
import { saveMyPhone, type MyProfile } from "../api/me";

export function MyJobCard({
  profile,
  onSaved,
}: {
  profile: MyProfile;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [phone, setPhone] = useState(profile.phone);
  const { job } = profile;
  const facts = [
    ["name", profile.name],
    ["email", profile.email],
    ["employeeCode", job?.employeeCode],
    ["designation", job?.designation],
    ["grade", job?.grade],
    ["joiningDate", job?.joiningDate],
    ["manager", profile.managerName],
  ].filter(([, value]) => value);

  async function save() {
    try {
      await saveMyPhone({ phone: phone.trim() });
      showToast(t("people.saved"), "success");
      onSaved();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("people.loadFailed"),
        "error",
      );
    }
  }

  return (
    <div className="mb-4">
      {facts.map(([key, value]) => (
        <p key={key}>
          <strong>{t(`ess.job.${key}`)}: </strong>
          {value}
        </p>
      ))}
      <div className="flex flex-wrap items-end gap-2">
        <Input
          label={t("ess.job.phone")}
          type="tel"
          maxLength={32}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <Button
          disabled={!phone.trim() || phone.trim() === profile.phone}
          onClick={() => void save()}
        >
          {t("people.save")}
        </Button>
      </div>
    </div>
  );
}
