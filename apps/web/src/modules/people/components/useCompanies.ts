import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { namedList, type Named } from "../api/lifecycle";

/** Further companies of the tenant; none, or none the caller may read, hides the filter. */
export function useCompanies(): Named[] {
  const { t } = useTranslation();
  const load = useCallback(
    () => namedList("/org/legal-entities").catch(() => [] as Named[]),
    [],
  );
  return useAsyncData(load, t("people.loadFailed")).data ?? [];
}
