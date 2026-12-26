import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AsyncBoundary,
  Button,
  Input,
  Modal,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { saveBlob } from "../../api/exports";
import {
  batchAction,
  batchFile,
  confirmBatch,
  getBatch,
} from "../../api/paymentBatches";
import { BatchLines } from "./BatchLines";

type Props = { id: string; onClose: () => void; onChanged: () => void };

/** One batch and what may be done with it now. The server checks each action again. */
export function BatchDetailDialog({ id, onClose, onChanged }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canWrite, canConfigure } = useAccess();
  const load = useCallback(() => getBatch(id), [id]);
  const {
    data: batch,
    loading,
    error,
    reload,
  } = useAsyncData(load, t("accounting.loadFailed"));
  const [failed, setFailed] = useState<string[]>([]);
  const [paidOn, setPaidOn] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [busy, setBusy] = useState(false);
  const payable = batch?.status === "approved" || batch?.status === "exported";
  const live = payable || batch?.status === "submitted";

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    try {
      await work();
      await reload();
      onChanged();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.documents.failed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }
  const download = () =>
    run(async () => {
      const file = await batchFile(id);
      saveBlob(new Blob([file.content], { type: "text/csv" }), file.fileName);
    });
  const toggle = (line: string) =>
    setFailed((now) =>
      now.includes(line) ? now.filter((l) => l !== line) : [...now, line],
    );

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("accounting.batches.detail")}
      maxWidth="720px"
    >
      <AsyncBoundary
        loading={loading}
        error={error}
        onRetry={() => void reload()}
        errorTitle={t("accounting.loadFailed")}
        retryLabel={t("accounting.documents.retry")}
      >
        {batch && (
          <div className="flex flex-col gap-4">
            <p className="text-sm">
              {batch.plannedDate} ·{" "}
              {t(`accounting.batches.statuses.${batch.status}`)}
            </p>
            <BatchLines
              batch={batch}
              failed={failed}
              onToggle={payable && canWrite ? toggle : undefined}
            />
            {payable && canWrite && (
              <Input
                type="date"
                label={t("accounting.batches.paidOn")}
                value={paidOn}
                onChange={(e) => setPaidOn(e.target.value)}
              />
            )}
            <div className="flex flex-wrap gap-2">
              {batch.status === "submitted" &&
                canConfigure &&
                !batch.isMine && (
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={busy}
                    onClick={() => void run(() => batchAction(id, "approve"))}
                  >
                    {t("accounting.drafts.approve")}
                  </Button>
                )}
              {payable && canWrite && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void download()}
                  >
                    {t("accounting.batches.file")}
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={busy}
                    onClick={() =>
                      void run(() =>
                        confirmBatch(id, { paidOn, failedLineIds: failed }),
                      )
                    }
                  >
                    {t("accounting.batches.confirm")}
                  </Button>
                </>
              )}
              {live && batch.status !== "exported" && canWrite && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void run(() => batchAction(id, "cancel"))}
                >
                  {t("accounting.batches.cancel")}
                </Button>
              )}
            </div>
          </div>
        )}
      </AsyncBoundary>
    </Modal>
  );
}
