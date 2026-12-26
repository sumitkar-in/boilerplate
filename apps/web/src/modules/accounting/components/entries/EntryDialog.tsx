import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  AsyncBoundary,
  Modal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { getPeriods } from "../../api";
import { listLedgers, listParties, type DocInput } from "../../api/documents";
import { saveEntry, type Entry, type EntryKind } from "../../api/entries";
import { DocumentForm } from "../documents/DocumentForm";

type Props = {
  kind: EntryKind;
  entry: Entry | null;
  onClose: () => void;
  onSaved: () => void;
};

/** A new expense or income entry, or a change to one not yet posted. */
export function EntryDialog({ kind, entry, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const load = useCallback(
    async () => ({
      periods: await getPeriods(),
      parties: (await listParties()).rows,
      ledgers: (await listLedgers()).rows,
    }),
    [],
  );
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );
  const currency = data?.periods.baseCurrency;

  async function save(body: DocInput) {
    await saveEntry(entry?.id ?? null, body);
    showToast(t("accounting.entries.saved"), "success");
    onSaved();
    onClose();
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t(`accounting.entries.${kind}.new`)}
      maxWidth="860px"
    >
      <AsyncBoundary
        loading={loading}
        error={error}
        onRetry={() => void reload()}
        errorTitle={t("accounting.loadFailed")}
        retryLabel={t("accounting.documents.retry")}
      >
        {data && currency && (
          <DocumentForm
            kind={kind}
            currency={currency}
            parties={data.parties}
            ledgers={data.ledgers}
            save={save}
            initial={
              entry
                ? {
                    date: entry.date,
                    narration: entry.narration,
                    input: entry.input,
                  }
                : undefined
            }
          />
        )}
      </AsyncBoundary>
    </Modal>
  );
}
