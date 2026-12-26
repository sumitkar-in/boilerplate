import { DefaultsCard } from "../components/settings/DefaultsCard";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { AsyncBoundary, Card, useAsyncData } from "@boilerplate/ui-common";
import { getChartTree } from "../api";
import { listBranches } from "../api/branches";
import { listLedgers } from "../api/documents";
import { getSettings, getSettingsMaps } from "../api/settings";
import { flattenGroups } from "../components/chart/groupOptions";
import { BranchAccessCard } from "../components/settings/BranchAccessCard";
import { ReceivableCareCard } from "../components/settings/ReceivableCareCard";
import { AgeingEdgesCard } from "../components/settings/AgeingEdgesCard";
import { BackdatingCard } from "../components/settings/BackdatingCard";
import { DraftApprovalCard } from "../components/settings/DraftApprovalCard";
import { PartyControlCard } from "../components/settings/PartyControlCard";
import { SystemLedgersCard } from "../components/settings/SystemLedgersCard";
import { useCanConfigure } from "../hooks";

/** Books set-up that is data, not code: system ledger roles, party ledger placement and ageing buckets. */
export function SettingsPage() {
  const { t } = useTranslation();
  const canConfigure = useCanConfigure();
  const load = useCallback(
    async () => ({
      maps: await getSettingsMaps(),
      settings: await getSettings(),
      ledgers: (await listLedgers()).rows,
      groups: flattenGroups(await getChartTree()),
      branches: canConfigure ? await listBranches(false) : [],
    }),
    [canConfigure],
  );
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );
  const notReady =
    data &&
    data.maps.systemLedgers.length === 0 &&
    data.maps.partyControl.length === 0;

  return (
    <AsyncBoundary
      loading={loading}
      error={error}
      onRetry={() => void reload()}
      errorTitle={t("accounting.loadFailed")}
      retryLabel={t("accounting.documents.retry")}
    >
      {data && (
        <section
          className="flex flex-col gap-4"
          aria-label={t("accounting.settings.title")}
        >
          {notReady && (
            <Card>
              <p className="text-sm">{t("accounting.settings.noChart")}</p>
            </Card>
          )}
          {!notReady && (
            <>
              <SystemLedgersCard
                maps={data.maps}
                ledgers={data.ledgers}
                canConfigure={canConfigure}
                onSaved={() => void reload()}
              />
              <PartyControlCard
                key={JSON.stringify(data.maps.partyControl)}
                maps={data.maps}
                groups={data.groups}
                canConfigure={canConfigure}
                onSaved={() => void reload()}
              />
            </>
          )}
          {canConfigure && data.branches.length > 0 && (
            <BranchAccessCard branches={data.branches} />
          )}
          <DefaultsCard
            ledgers={data.ledgers}
            branches={data.branches}
            canConfigure={canConfigure}
          />
          <DraftApprovalCard canConfigure={canConfigure} />
          <BackdatingCard canConfigure={canConfigure} />
          <ReceivableCareCard ledgers={data.ledgers} canConfigure={canConfigure} />
          <AgeingEdgesCard
            key={JSON.stringify(data.settings.ageingEdges)}
            settings={data.settings}
            canConfigure={canConfigure}
            onSaved={() => void reload()}
          />
        </section>
      )}
    </AsyncBoundary>
  );
}
