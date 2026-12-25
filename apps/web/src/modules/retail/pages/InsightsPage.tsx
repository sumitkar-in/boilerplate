import { useAccess } from "@boilerplate/ui-common";
import { AskReport } from "../components/insights/AskReport";
import { SalesSummary } from "../components/insights/SalesSummary";
import { DemandTable } from "../components/insights/DemandTable";
import { UnusualList } from "../components/insights/UnusualList";

/** Demand, reorder suggestions and, for admins, bills worth a second look. */
export function InsightsPage() {
  const { canConfigure } = useAccess();
  return (
    <div className="ui-page-body flex flex-col gap-6">
      <SalesSummary />
      <AskReport />
      <DemandTable />
      {canConfigure && <UnusualList />}
    </div>
  );
}
