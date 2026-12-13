import { PdfButton } from "../../../core/components/PdfButton";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import {
  Button,
  ConfirmDialog,
  useAccess,
  useToast,
} from "@boilerplate/ui-common";
import {
  listStockDocuments,
  reverseStockDocument,
  type StockDocument,
} from "../api/stock";
import { StockDocumentModal } from "../components/StockDocumentModal";
import { StockListPage } from "../components/StockListPage";
import { textColumn } from "../components/masterColumns";

const today = () => new Date().toISOString().slice(0, 10);

export function StockDocumentsPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const [creating, setCreating] = useState<(() => void) | null>(null);
  const [reversing, setReversing] = useState<{
    doc: StockDocument;
    reload: () => Promise<unknown>;
  } | null>(null);
  const key = useRef(`rev-${crypto.randomUUID()}`);
  const columns = useMemo(
    () => [
      textColumn<StockDocument>(
        "number",
        t("inventory.documents.number"),
        (r) => r.number,
      ),
      textColumn<StockDocument>("type", t("inventory.documents.type"), (r) =>
        t(`inventory.documents.types.${r.type}`, { defaultValue: r.type }),
      ),
      textColumn<StockDocument>(
        "date",
        t("inventory.documents.date"),
        (r) => r.documentDate,
      ),
    ],
    [t],
  );

  async function reverse() {
    if (!reversing) return;
    try {
      await reverseStockDocument(reversing.doc.id, {
        documentDate: today(),
        idempotencyKey: key.current,
      });
      key.current = `rev-${crypto.randomUUID()}`;
      showToast(t("inventory.documents.reversed"), "success");
      await reversing.reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("inventory.loadFailed"),
        "error",
      );
    }
    setReversing(null);
  }

  return (
    <>
      <StockListPage<StockDocument>
        i18n="inventory.documents"
        load={listStockDocuments}
        columns={columns}
        rowKey={(r) => r.id}
        toolbar={(reload) =>
          canConfigure ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setCreating(() => reload)}
            >
              <Plus size={14} aria-hidden="true" />
              {t("inventory.documents.new")}
            </Button>
          ) : undefined
        }
        actions={(r, reload) => (
          <div className="flex gap-1">
            <PdfButton
              path={`/inventory/documents/${r.id}/pdf`}
              variant="ghost"
            />
            {canConfigure && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setReversing({ doc: r, reload })}
              >
                {t("inventory.documents.reverse")}
              </Button>
            )}
          </div>
        )}
      />
      {creating && (
        <StockDocumentModal
          onClose={() => setCreating(null)}
          onDone={() => void creating()}
        />
      )}
      {reversing && (
        <ConfirmDialog
          isOpen
          danger
          title={t("inventory.documents.reverse")}
          message={t("inventory.documents.reverseConfirm", {
            number: reversing.doc.number,
          })}
          confirmLabel={t("inventory.documents.reverse")}
          cancelLabel={t("inventory.cancel")}
          onConfirm={() => void reverse()}
          onCancel={() => setReversing(null)}
        />
      )}
    </>
  );
}
