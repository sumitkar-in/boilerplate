import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, StatusPill } from "@boilerplate/ui-common";
import {
  approveYearClose,
  cancelYearClose,
  reopenYearClose,
  type YearClose,
} from "../../api";

type Props = {
  close: YearClose;
  /** Only the latest closed year can be reopened. */
  canReopen: boolean;
  canConfigure: boolean;
  busy: boolean;
  run: (action: () => Promise<unknown>, doneKey: string) => void;
};

const TONES = {
  pending: "warning",
  closed: "success",
  cancelled: "neutral",
  reopened: "neutral",
} as const;

/** One year close: its state, and the step this person may take next. */
export function YearCloseRow({
  close: c,
  canReopen,
  canConfigure,
  busy,
  run,
}: Props) {
  const { t } = useTranslation();
  const [reopening, setReopening] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-md border border-[var(--border)] px-3 py-2">
      <span className="font-medium">
        {c.yearStart} – {c.yearEnd}
      </span>
      <StatusPill
        label={t(`accounting.yearClose.status.${c.status}`)}
        tone={TONES[c.status]}
      />
      <span className="grow text-xs text-[var(--text-muted)]">
        {new Date(c.requestedAt).toLocaleString()}
        {c.reopenReason && ` · ${c.reopenReason}`}
      </span>
      {canConfigure && c.status === "pending" && (
        <>
          <Button
            disabled={busy}
            onClick={() =>
              run(() => approveYearClose(c.id), "accounting.yearClose.approved")
            }
          >
            {t("accounting.yearClose.approve")}
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() =>
              run(() => cancelYearClose(c.id), "accounting.yearClose.cancelled")
            }
          >
            {t("accounting.yearClose.cancel")}
          </Button>
        </>
      )}
      {canConfigure && c.status === "closed" && canReopen && !reopening && (
        <Button variant="ghost" onClick={() => setReopening(true)}>
          {t("accounting.yearClose.reopen")}
        </Button>
      )}
      {reopening && (
        <div className="flex w-full items-end gap-2 sm:w-auto">
          <Input
            label={t("accounting.yearClose.reason")}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button
            disabled={busy || reason.trim().length < 3}
            onClick={() =>
              run(
                () => reopenYearClose(c.id, reason.trim()),
                "accounting.yearClose.reopened",
              )
            }
          >
            {t("accounting.yearClose.reopenConfirm")}
          </Button>
        </div>
      )}
    </li>
  );
}
