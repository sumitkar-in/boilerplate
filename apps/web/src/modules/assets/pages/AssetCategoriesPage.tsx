import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { Button, useAccess } from "@boilerplate/ui-common";
import { listCategories, type AssetCategory } from "../api/assets";
import { CategoryFormModal } from "../components/CategoryFormModal";
import { ListPage } from "../components/ListPage";

export function AssetCategoriesPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const [form, setForm] = useState<{
    row: AssetCategory | null;
    reload: () => Promise<unknown>;
  } | null>(null);
  const columns = useMemo(() => {
    const text = (
      key: string,
      title: string,
      v: (r: AssetCategory) => string,
    ) => ({ key, title, filterable: false, sortable: false, getValue: v });
    return [
      text("code", t("assets.code"), (r) => r.code),
      text("name", t("assets.name"), (r) => r.name),
      text("method", t("assets.categories.method"), (r) =>
        t(`assets.categories.methods.${r.method}`),
      ),
      text("basis", t("assets.categories.basis"), (r) =>
        r.method === "slm"
          ? t("assets.categories.months", { n: r.usefulLifeMonths ?? 0 })
          : `${((r.rateBp ?? 0) / 100).toFixed(2)}%`,
      ),
    ];
  }, [t]);
  return (
    <>
      <ListPage<AssetCategory>
        i18n="assets.categories"
        load={listCategories}
        columns={columns}
        rowKey={(r) => r.id}
        toolbar={(reload) =>
          canConfigure ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setForm({ row: null, reload })}
            >
              <Plus size={14} aria-hidden="true" />
              {t("assets.categories.new")}
            </Button>
          ) : undefined
        }
        actions={(row, reload) =>
          canConfigure ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setForm({ row, reload })}
            >
              {t("assets.edit")}
            </Button>
          ) : null
        }
      />
      {form && (
        <CategoryFormModal
          row={form.row}
          onClose={() => setForm(null)}
          onDone={() => void form.reload()}
        />
      )}
    </>
  );
}
