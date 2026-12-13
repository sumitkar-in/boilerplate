import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { getRegions, getTaxSettings } from "../../api/tax";
import { regionLabel } from "./regions";

/** The states of a country as picker options; empty while loading or when no country has a list. */
export function useRegions(country: string | null) {
  const { t } = useTranslation();
  const load = useCallback(
    async () => (country ? await getRegions(country) : null),
    [country],
  );
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  const options = useMemo(
    () =>
      (data?.regions ?? []).map((r) => ({
        value: r.code,
        label: regionLabel(r),
      })),
    [data],
  );
  return {
    options,
    regionLabel: data?.regionLabel ?? "",
    taxIdName: data?.taxId?.name,
  };
}

/** The states of the country chosen in the tax settings (empty when none is chosen). */
export function useCompanyRegions() {
  const { t } = useTranslation();
  const { data } = useAsyncData(getTaxSettings, t("accounting.loadFailed"));
  return useRegions(data?.country ?? null);
}
