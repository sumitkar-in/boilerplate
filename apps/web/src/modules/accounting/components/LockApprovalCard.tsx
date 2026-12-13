import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Card, StatusPill, useToast } from "@boilerplate/ui-common";
import { isPending, setLockApproval, type LockRequest } from "../api";
import { LockRequestItem } from "./LockRequestItem";

type Props = {
  required: boolean;
  requests: LockRequest[];
  canConfigure: boolean;
  onChanged: () => void;
};

/** Second-person approval of lock changes: the switch and the requests. */
export function LockApprovalCard({
  required,
  requests,
  canConfigure,
  onChanged,
}: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>, doneKey: string) {
    setBusy(true);
    try {
      const result = await action();
      const waiting =
        typeof result === "object" && result !== null && isPending(result);
      showToast(
        t(waiting ? "accounting.periods.sentForApproval" : doneKey),
        "success",
      );
      onChanged();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title={t("accounting.periods.approvalTitle")}
      actions={
        <StatusPill
          label={t(
            required
              ? "accounting.periods.approvalOn"
              : "accounting.periods.approvalOff",
          )}
          tone={required ? "success" : "neutral"}
          dot={false}
        />
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-xs text-[var(--text-muted)] m-0">
          {t("accounting.periods.approvalHint")}
        </p>
        {canConfigure && (
          <div>
            <Button
              variant={required ? "ghost" : undefined}
              disabled={busy}
              onClick={() =>
                void run(
                  () => setLockApproval(!required),
                  "accounting.periods.approvalSaved",
                )
              }
            >
              {t(
                required
                  ? "accounting.periods.approvalTurnOff"
                  : "accounting.periods.approvalTurnOn",
              )}
            </Button>
          </div>
        )}
        {requests.length > 0 && (
          <ul className="flex flex-col gap-2">
            {requests.map((r) => (
              <LockRequestItem
                key={r.id}
                request={r}
                busy={busy}
                run={(action, doneKey) => void run(action, doneKey)}
              />
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
