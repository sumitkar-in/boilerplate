import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAccess, useAsyncData } from "@boilerplate/ui-common";
import { listTypes } from "../api/leave";
import { PendingTable } from "../components/PendingTable";
import { RequestTable } from "../components/RequestTable";

/** What waits for the caller, then the history: everyone's for administrators, the team's otherwise. */
export function ApprovalsPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { data } = useAsyncData(listTypes, t("leave.loadFailed"));
  const [decisions, setDecisions] = useState(0);
  return (
    <div className="flex flex-col gap-4">
      <PendingTable
        subject="leave.request"
        onDecided={() => setDecisions((n) => n + 1)}
      />
      <PendingTable subject="leave.comp-off" />
      <PendingTable subject="leave.holiday-claim" />
      <RequestTable
        key={decisions}
        scope={canConfigure ? "all" : "team"}
        types={data ?? []}
      />
    </div>
  );
}
