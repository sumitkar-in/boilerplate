import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  AsyncBoundary,
  Modal,
  MoneyDisplay,
  StatusPill,
  useAsyncData,
} from "@boilerplate/ui-common";
import { listLedgers } from "../../api/documents";
import { getDraft, getDraftApproval } from "../../api/drafts";
import { AttachmentsPanel } from "../AttachmentsPanel";
import { DraftActions } from "./DraftActions";
import { DraftLines } from "./DraftLines";
import { DRAFT_TONE, isEditable } from "./draftStatus";

type Props = { id: string; onClose: () => void; onChanged: () => void };

/** One draft: its lines, documents, approval history and actions. */
export function DraftDetail({ id, onClose, onChanged }: Props) {
  const { t } = useTranslation();
  const load = useCallback(
    async () => ({
      draft: await getDraft(id),
      approval: await getDraftApproval(),
      ledgers: (await listLedgers()).rows,
    }),
    [id],
  );
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );
  const draft = data?.draft;

  return (
    <Modal isOpen onClose={onClose} title={t("accounting.drafts.detail")} maxWidth="720px">
      <AsyncBoundary
        loading={loading}
        error={error}
        onRetry={() => void reload()}
        errorTitle={t("accounting.loadFailed")}
        retryLabel={t("accounting.documents.retry")}
      >
        {draft && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <StatusPill
                label={t(`accounting.drafts.statuses.${draft.status}`)}
                tone={DRAFT_TONE[draft.status]}
              />
              <span>{t(`accounting.voucherTypes.kinds.${draft.kind}`)}</span>
              <span>{draft.voucherDate}</span>
              <MoneyDisplay minorUnits={draft.totalMinor} currency={draft.currency} />
            </div>
            {draft.failureReason && (
              <p role="alert" className="text-sm">{draft.failureReason}</p>
            )}
            <DraftLines draft={draft} ledgers={data.ledgers} />
            <AttachmentsPanel
              subjectType="voucher-draft"
              subjectId={draft.id}
              canAdd={draft.status !== "cancelled"}
              canRemove={isEditable(draft.status)}
            />
            {!!draft.history?.length && (
              <ul className="text-sm text-[var(--text-muted)]">
                {draft.history.map((h, i) => (
                  <li key={i}>
                    {new Date(h.createdAt).toLocaleString()} ·{" "}
                    {t(`accounting.drafts.history.${h.action}`, h.action)}
                    {h.note ? ` · ${h.note}` : ""}
                  </li>
                ))}
              </ul>
            )}
            <DraftActions
              draft={draft}
              needsApproval={data.approval.kinds.includes(draft.kind)}
              onDone={() => {
                void reload();
                onChanged();
              }}
            />
          </div>
        )}
      </AsyncBoundary>
    </Modal>
  );
}
