import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Button, useAccess, useToast } from "@boilerplate/ui-common";
import {
  decideRequest,
  draftAction,
  type VoucherDraft,
} from "../../api/drafts";
import { isEditable } from "./draftStatus";

type Props = {
  draft: VoucherDraft;
  needsApproval: boolean;
  onDone: () => void;
};

/** What the viewer may do with a draft now. The server checks every one of these again. */
export function DraftActions({ draft, needsApproval, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canWrite } = useAccess();
  const navigate = useNavigate();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(work: () => Promise<unknown>, message: string) {
    setBusy(true);
    try {
      await work();
      showToast(t(message), "success");
      onDone();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.drafts.failed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }
  if (!canWrite) return null;
  const mine = draft.isMine && isEditable(draft.status);
  const decide = (d: "approve" | "reject") =>
    run(
      () => decideRequest(draft.approvalRequestId!, d, note),
      `accounting.drafts.done.${d}`,
    );
  const act = (a: "submit" | "post" | "cancel") =>
    run(() => draftAction(draft.id, a), `accounting.drafts.done.${a}`);

  return (
    <div className="flex flex-col gap-2">
      {draft.canDecide && (
        <textarea
          className="ui-textarea text-sm"
          rows={2}
          aria-label={t("accounting.drafts.note")}
          placeholder={t("accounting.drafts.note")}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      )}
      <div className="flex flex-wrap gap-2">
        {draft.canDecide && (
          <>
            <Button size="sm" variant="primary" disabled={busy}
              onClick={() => void decide("approve")}>
              {t("accounting.drafts.approve")}
            </Button>
            <Button size="sm" variant="danger" disabled={busy || !note.trim()}
              onClick={() => void decide("reject")}>
              {t("accounting.drafts.reject")}
            </Button>
          </>
        )}
        {mine && (
          <>
            <Button size="sm" variant="primary" disabled={busy}
              onClick={() => void act(needsApproval ? "submit" : "post")}>
              {t(`accounting.drafts.${needsApproval ? "submit" : "post"}`)}
            </Button>
            {!draft.payload.document && (
              <Button size="sm" variant="outline" disabled={busy}
                onClick={() => navigate(`../vouchers?draft=${draft.id}`)}>
                {t("accounting.drafts.edit")}
              </Button>
            )}
          </>
        )}
        {!draft.payload.document && (
          <Button size="sm" variant="outline" disabled={busy}
            onClick={() => navigate(`../vouchers?copy=${draft.id}`)}>
            {t("accounting.drafts.duplicate")}
          </Button>
        )}
        {draft.status !== "posted" && draft.status !== "cancelled" && (
          <Button size="sm" variant="ghost" disabled={busy}
            onClick={() => void act("cancel")}>
            {t("accounting.drafts.cancel")}
          </Button>
        )}
      </div>
    </div>
  );
}
