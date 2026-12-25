import { useTranslation } from "react-i18next";
import { useAccess, useAsyncData } from "@boilerplate/ui-common";
import { listTypes } from "../api/leave";
import { RequestTable } from "../components/RequestTable";

/** Administrators see every request; other members see their direct reports'. */
export function ApprovalsPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { data } = useAsyncData(listTypes, t("leave.loadFailed"));
  return (
    <RequestTable scope={canConfigure ? "all" : "team"} types={data ?? []} />
  );
}
