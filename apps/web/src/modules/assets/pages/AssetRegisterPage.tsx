import { apiDownload } from "../../../core/api-client";
import { AssetHistoryModal } from "../components/AssetHistoryModal";
import { PdfButton } from "../../../core/components/PdfButton";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import {
  Button,
  ConfirmDialog,
  useAccess,
  useToast,
} from "@boilerplate/ui-common";
import { deleteAsset, listAssets, type Asset } from "../api/assets";
import { AssetFormModal } from "../components/AssetFormModal";
import { CapitaliseModal } from "../components/CapitaliseModal";
import { DisposeModal } from "../components/DisposeModal";
import { assetColumns } from "../components/assetColumns";
import { ListPage } from "../components/ListPage";

type Reload = () => Promise<unknown>;
type Dialog =
  | { kind: "new"; reload: Reload }
  | { kind: "capitalise"; asset: Asset; reload: Reload }
  | { kind: "dispose"; asset: Asset; reload: Reload }
  | { kind: "delete"; asset: Asset; reload: Reload }
  | { kind: "history"; asset: Asset; reload: Reload };

export function AssetRegisterPage() {
  const { t, i18n } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const columns = useMemo(
    () => assetColumns(t, i18n.language),
    [t, i18n.language],
  );

  async function downloadRegister() {
    try {
      const url = URL.createObjectURL(await apiDownload("/assets/export"));
      const a = document.createElement("a");
      a.href = url;
      a.download = "asset-register.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("assets.loadFailed"),
        "error",
      );
    }
  }

  async function remove(d: Extract<Dialog, { kind: "delete" }>) {
    try {
      await deleteAsset(d.asset.id);
      showToast(t("assets.deleted"), "success");
      await d.reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("assets.loadFailed"),
        "error",
      );
    }
    setDialog(null);
  }

  return (
    <>
      <ListPage<Asset>
        i18n="assets.register"
        load={listAssets}
        columns={columns}
        rowKey={(r) => r.id}
        toolbar={(reload) => (
          <>
            <PdfButton path="/assets/pdf" />
            <Button
              variant="outline"
              size="sm"
              onClick={() => void downloadRegister()}
            >
              {t("assets.history.csv")}
            </Button>
            {canConfigure && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setDialog({ kind: "new", reload })}
              >
                <Plus size={14} aria-hidden="true" />
                {t("assets.register.new")}
              </Button>
            )}
          </>
        )}
        actions={(asset, reload) => (
          <>
            {asset.status !== "draft" && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setDialog({ kind: "history", asset, reload })}
              >
                {t("assets.history.open")}
              </Button>
            )}
            {canConfigure && asset.status !== "disposed" ? (
              <>
                {asset.status === "draft" ? (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setDialog({ kind: "capitalise", asset, reload })
                      }
                    >
                      {t("assets.register.capitaliseAction")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setDialog({ kind: "delete", asset, reload })
                      }
                    >
                      {t("assets.delete")}
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setDialog({ kind: "dispose", asset, reload })
                    }
                  >
                    {t("assets.register.disposeAction")}
                  </Button>
                )}
              </>
            ) : null}
          </>
        )}
      />
      {dialog?.kind === "new" && (
        <AssetFormModal
          onClose={() => setDialog(null)}
          onDone={() => void dialog.reload()}
        />
      )}
      {dialog?.kind === "capitalise" && (
        <CapitaliseModal
          asset={dialog.asset}
          onClose={() => setDialog(null)}
          onDone={() => void dialog.reload()}
        />
      )}
      {dialog?.kind === "dispose" && (
        <DisposeModal
          asset={dialog.asset}
          onClose={() => setDialog(null)}
          onDone={() => void dialog.reload()}
        />
      )}
      {dialog?.kind === "history" && (
        <AssetHistoryModal
          asset={dialog.asset}
          canChange={canConfigure}
          onClose={() => setDialog(null)}
          onDone={() => void dialog.reload()}
        />
      )}
      {dialog?.kind === "delete" && (
        <ConfirmDialog
          isOpen
          danger
          title={t("assets.delete")}
          message={t("assets.deleteConfirm", { no: dialog.asset.assetNo })}
          confirmLabel={t("assets.delete")}
          cancelLabel={t("assets.cancel")}
          onConfirm={() => void remove(dialog)}
          onCancel={() => setDialog(null)}
        />
      )}
    </>
  );
}
