import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, StatusPill } from "@boilerplate/ui-common";
import {
  approveLockRequest,
  cancelLockRequest,
  rejectLockRequest,
  type LockRequest,
} from "../api";

type Props = {
  request: LockRequest;
  busy: boolean;
  run: (action: () => Promise<unknown>, doneKey: string) => void;
};

const TONES = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
  cancelled: "neutral",
} as const;

/** One lock change request: what it asks for, and what this person may do with it. */
export function LockRequestItem({ request: r, busy, run }: Props) {
  const { t } = useTranslation();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const what = t(`accounting.periods.requestKinds.${r.kind}`, {
    date: r.lockedThrough ?? t("accounting.periods.none"),
    from: r.fromDate,
    to: r.toDate,
  });
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-md border border-[var(--border)] px-3 py-2">
      <span className="font-medium">{what}</span>
      <StatusPill
        label={t(`accounting.periods.requestStatus.${r.status}`)}
        tone={TONES[r.status]}
      />
      <span className="text-xs text-[var(--text-muted)] grow">
        {new Date(r.requestedAt).toLocaleString()}
        {r.reason && ` · ${r.reason}`}
        {r.decisionNote && ` · ${r.decisionNote}`}
      </span>
      {r.canDecide && !rejecting && (
        <>
          <Button
            disabled={busy}
            onClick={() =>
              run(() => approveLockRequest(r.id), "accounting.periods.approved")
            }
          >
            {t("accounting.periods.approve")}
          </Button>
          <Button variant="ghost" onClick={() => setRejecting(true)}>
            {t("accounting.periods.reject")}
          </Button>
        </>
      )}
      {r.canCancel && (
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() =>
            run(() => cancelLockRequest(r.id), "accounting.periods.cancelled")
          }
        >
          {t("accounting.periods.cancelRequest")}
        </Button>
      )}
      {rejecting && r.canDecide && (
        <div className="flex items-end gap-2 w-full sm:w-auto">
          <Input
            label={t("accounting.periods.rejectNote")}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button
            disabled={busy || note.trim().length < 3}
            onClick={() =>
              run(
                () => rejectLockRequest(r.id, note),
                "accounting.periods.rejected",
              )
            }
          >
            {t("accounting.periods.rejectConfirm")}
          </Button>
        </div>
      )}
    </li>
  );
}
