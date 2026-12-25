import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { VOUCHER_DRAFT_KINDS, type VoucherDraftKind } from "@boilerplate/contracts";
import { Button, Card, useAsyncData, useToast } from "@boilerplate/ui-common";
import {
  decideRequest,
  getDraftApproval,
  setDraftApproval,
} from "../../api/drafts";

/** Which manual vouchers need a second person. Turning one off itself needs that second person. */
export function DraftApprovalCard({ canConfigure }: { canConfigure: boolean }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const load = useCallback(() => getDraftApproval(), []);
  const { data, reload } = useAsyncData(load, t("accounting.loadFailed"));

  async function run(work: () => Promise<unknown>) {
    try {
      await work();
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.drafts.failed"),
        "error",
      );
    }
  }
  if (!data) return null;
  // While a change waits, the boxes show what was asked for.
  const chosen = data.pending?.kinds ?? data.kinds;
  const toggle = (kind: VoucherDraftKind, on: boolean) =>
    run(() =>
      setDraftApproval(
        on ? [...chosen, kind] : chosen.filter((k) => k !== kind),
      ),
    );

  return (
    <Card title={t("accounting.draftApproval.title")}>
      <div className="flex flex-col gap-3 text-sm">
        <p>{t("accounting.draftApproval.help")}</p>
        <div className="flex flex-wrap gap-4">
          {VOUCHER_DRAFT_KINDS.map((kind) => (
            <label key={kind} className="flex flex-row! items-center gap-2">
              <input
                type="checkbox"
                checked={chosen.includes(kind)}
                disabled={!canConfigure}
                onChange={(e) => void toggle(kind, e.target.checked)}
              />
              {t(`accounting.voucherTypes.kinds.${kind}`)}
            </label>
          ))}
        </div>
        {data.pending && <p role="status">{t("accounting.draftApproval.pending")}</p>}
        {data.pending?.canDecide && (
          <div className="flex gap-2">
            <Button size="sm" variant="primary"
              onClick={() => void run(() => decideRequest(data.pending!.requestId, "approve", ""))}>
              {t("accounting.drafts.approve")}
            </Button>
            <Button size="sm" variant="danger"
              onClick={() => void run(() => decideRequest(data.pending!.requestId, "reject", t("accounting.draftApproval.rejected")))}>
              {t("accounting.drafts.reject")}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
