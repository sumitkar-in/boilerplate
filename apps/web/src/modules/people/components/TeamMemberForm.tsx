import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, useAsyncData } from "@boilerplate/ui-common";
import { allEmployees } from "../api/people";

type Props = {
  date: string;
  onDate: (date: string) => void;
  onAdd: (employeeId: string) => void;
};

/** One date serves both actions: joining from it, or leaving on it. */
export function TeamMemberForm({ date, onDate, onAdd }: Props) {
  const { t } = useTranslation();
  const [employeeId, setEmployeeId] = useState("");
  const { data } = useAsyncData(allEmployees, t("people.loadFailed"));
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Input
        label={t("people.org.date")}
        placeholder="YYYY-MM-DD"
        value={date}
        onChange={(e) => onDate(e.target.value)}
      />
      <label className="flex flex-col text-sm">
        {t("people.profiles.employee")}
        <select
          value={employeeId}
          onChange={(e) => setEmployeeId(e.target.value)}
        >
          <option value="">{t("people.masters.none")}</option>
          {(data ?? []).map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
      </label>
      <Button disabled={!date || !employeeId} onClick={() => onAdd(employeeId)}>
        {t("people.org.addMember")}
      </Button>
    </div>
  );
}
