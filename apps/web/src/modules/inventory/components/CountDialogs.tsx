import { useTranslation } from "react-i18next";
import { ConfirmDialog, SchemaFormModal } from "@boilerplate/ui-common";
import type { Warehouse } from "../api/masters";
import {
  createCountSheet,
  deleteCountSheet,
  postCountSheet,
  type CountSheet,
} from "../api/stock";
import { CountLinesModal } from "./CountLinesModal";

export type Reload = () => Promise<unknown>;
export type CountDialog =
  | { kind: "new"; reload: Reload }
  | { kind: "lines" | "post" | "delete"; sheet: CountSheet; reload: Reload };
const today = () => new Date().toISOString().slice(0, 10);

/** The dialog the counts page has open: new sheet, enter counts, or confirm post or delete. */
export function CountDialogs({
  dialog,
  houses,
  run,
  close,
}: {
  dialog: CountDialog;
  houses: Warehouse[];
  run: (work: () => Promise<unknown>, reload: Reload) => Promise<void>;
  close: () => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      {dialog?.kind === "new" && (
        <SchemaFormModal
          isOpen
          title={t("inventory.counts.new")}
          fields={[
            {
              key: "warehouseId",
              label: t("inventory.stock.warehouse"),
              type: "select",
              required: true,
              options: (houses ?? []).map((w) => ({
                value: w.id,
                label: w.name,
              })),
            },
            {
              key: "sheetDate",
              label: t("inventory.counts.date"),
              required: true,
              placeholder: "YYYY-MM-DD",
            },
            { key: "narration", label: t("inventory.counts.narration") },
          ]}
          initial={{ sheetDate: today() }}
          isSubmitting={false}
          cancelLabel={t("inventory.cancel")}
          saveLabel={t("inventory.save")}
          onClose={() => close()}
          onSubmit={(v) =>
            void run(
              () =>
                createCountSheet({
                  warehouseId: String(v.warehouseId),
                  sheetDate: String(v.sheetDate),
                  narration: String(v.narration ?? "").trim() || undefined,
                }),
              dialog.reload,
            )
          }
        />
      )}
      {dialog?.kind === "lines" && (
        <CountLinesModal
          sheetId={dialog.sheet.id}
          onClose={() => close()}
          onDone={() => void dialog.reload()}
        />
      )}
      {(dialog?.kind === "post" || dialog?.kind === "delete") && (
        <ConfirmDialog
          isOpen
          danger={dialog.kind === "delete"}
          title={t(
            dialog.kind === "post"
              ? "inventory.counts.post"
              : "inventory.delete",
          )}
          message={t(
            dialog.kind === "post"
              ? "inventory.counts.postConfirm"
              : "inventory.deleteConfirm",
          )}
          confirmLabel={t(
            dialog.kind === "post"
              ? "inventory.counts.post"
              : "inventory.delete",
          )}
          cancelLabel={t("inventory.cancel")}
          onConfirm={() =>
            void run(
              () =>
                dialog.kind === "post"
                  ? postCountSheet(dialog.sheet.id)
                  : deleteCountSheet(dialog.sheet.id),
              dialog.reload,
            )
          }
          onCancel={() => close()}
        />
      )}
    </>
  );
}
