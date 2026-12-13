import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData, useServerTable } from "@boilerplate/ui-common";
import { listPartyPage } from "../../api/receivables";

/** The parties list: server-side search, filters, sort and paging, plus the registration type filter. */
export function usePartyList() {
  const { t } = useTranslation();
  const table = useServerTable();
  const [registrationType, setRegistrationType] = useState("");
  const query = useMemo(
    () => ({ ...table.query, registrationType }),
    [table.query, registrationType],
  );
  const load = useCallback(() => listPartyPage(query), [query]);
  const list = useAsyncData(load, t("accounting.loadFailed"));
  const changeRegistrationType = (value: string) => {
    setRegistrationType(value);
    table.setPage(1);
  };
  return { ...list, table, registrationType, changeRegistrationType };
}
