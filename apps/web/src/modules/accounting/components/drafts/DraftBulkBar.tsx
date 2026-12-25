import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BulkActionBar, useAccess, useToast } from "@boilerplate/ui-common";
import { bulkDrafts } from "../../api/drafts";

type Props = {
  selected: string[];
  onClear: () => void;
  onDone: () => void;
};

/** Submit, post or cancel the ticked drafts. Each one is checked on its own; the first refusal is shown. */
export function DraftBulkBar({ selected, onClear, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canWrite } = useAccess();
  const [busy, setBusy] = useState(false);
  if (!canWrite || selected.length === 0) return null;

  async function run(action: string) {
    setBusy(true);
    try {
      const { results } = await bulkDrafts(action, selected);
      const failed = results.filter((r) => !r.ok);
      showToast(
        t("accounting.drafts.bulkResult", {
          done: results.length - failed.length,
          failed: failed.length,
        }) + (failed[0] ? ` ${failed[0].message}` : ""),
        failed.length ? "info" : "success",
      );
      onClear();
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

  return (
    <BulkActionBar
      summary={t("common.selected", { count: selected.length })}
      clearLabel={t("common.clearSelection")}
      busy={busy}
      onClear={onClear}
      actions={(["submit", "post", "cancel"] as const).map((id) => ({
        id,
        label: t(`accounting.drafts.${id}`),
        danger: id === "cancel",
        onRun: () => void run(id),
      }))}
    />
  );
}
