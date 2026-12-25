import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  Button,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { myClaims, withdrawClaim, type Claim } from "../api/claims";
import { claimColumns } from "../claimColumns";
import { ClaimForm } from "../components/ClaimForm";
import { drawn } from "../components/col";
import { WaitingClaims } from "../components/WaitingClaims";

export function MyClaimsPage() {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const { data, reload } = useAsyncData(myClaims, failed);

  async function withdraw(id: string) {
    try {
      await withdrawClaim(id);
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  const columns = [
    ...claimColumns<Claim>(t, i18n.language),
    drawn<Claim>("act", "", (r) =>
      r.status === "pending" ||
      (r.kind === "advance" && r.status === "approved") ? (
        <Button size="sm" variant="ghost" onClick={() => void withdraw(r.id)}>
          {t("payroll.claims.withdraw")}
        </Button>
      ) : null,
    ),
  ];

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("payroll.claims.title")}
    >
      <div className="ui-page-body">
        <WaitingClaims />
        {data && (
          <ClaimForm
            categories={data.categories}
            maxInstalments={data.maxInstalments}
            onDone={reload}
          />
        )}
        <AdvancedDataTable<Claim>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          emptyMessage={t("payroll.claims.empty")}
        />
      </div>
    </section>
  );
}
