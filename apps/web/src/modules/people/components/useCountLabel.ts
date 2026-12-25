import { useTranslation } from "react-i18next";
import type { HeadcountGroup } from "../api/organisation";
import { useCompanies } from "./useCompanies";
import { usePlacementOptions, type PlacementKey } from "./usePlacementOptions";

/** The name behind each counted id. */
export function useCountLabel() {
  const { t } = useTranslation();
  const options = usePlacementOptions();
  const companies = useCompanies();
  return (group: HeadcountGroup, id: string) => {
    if (!id) return t("people.masters.none");
    if (group === "type") return t(`people.types.${id}`);
    if (group === "workTime") return t(`people.workTimes.${id}`);
    if (group === "companyId")
      return id === "main"
        ? t("people.profiles.mainCompany")
        : (companies.find((c) => c.id === id)?.name ?? "…");
    return (
      options?.[group as PlacementKey].find((o) => o.id === id)?.name ?? "…"
    );
  };
}
