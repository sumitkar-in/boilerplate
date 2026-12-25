import { useAccess } from "@boilerplate/ui-common";
import { DemandTable } from "../components/insights/DemandTable";
import { UnusualList } from "../components/insights/UnusualList";

/** Demand, reorder suggestions and, for admins, bills worth a second look. */
export function InsightsPage() {
  const { canConfigure } = useAccess();
  return (
    <div className="ui-page-body flex flex-col gap-6">
      <DemandTable />
      {canConfigure && <UnusualList />}
    </div>
  );
}
