import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useAccess, useAsyncData } from "@boilerplate/ui-common";
import {
  addRelation,
  getPersonal,
  removeRelation,
  saveAddress,
  savePersonal,
} from "../api/personal";
import { PersonalCard } from "./PersonalCard";

/** Hidden when the caller may not read personal data. */
export function PersonalSection({ employeeId }: { employeeId: string }) {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const load = useCallback(() => getPersonal(employeeId), [employeeId]);
  const { data, reload } = useAsyncData(load, t("people.loadFailed"));
  const save = useMemo(
    () => ({
      details: (v: object) => savePersonal(employeeId, v),
      address: (v: object) => saveAddress(employeeId, v),
      relation: (v: object) => addRelation(employeeId, v),
    }),
    [employeeId],
  );
  if (!data) return null;
  return (
    <PersonalCard
      record={data}
      canEdit={canConfigure}
      save={save}
      remove={(id) => removeRelation(employeeId, id)}
      onChange={() => void reload()}
    />
  );
}
