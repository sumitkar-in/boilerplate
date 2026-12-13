import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { Button, useAccess } from "@boilerplate/ui-common";
import { listProducts, type LoanProduct } from "../api/loans";
import { ListPage } from "../components/ListPage";
import { ProductFormModal } from "../components/ProductFormModal";

export function ProductsPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const [form, setForm] = useState<{
    row: LoanProduct | null;
    reload: () => Promise<unknown>;
  } | null>(null);
  const columns = useMemo(() => {
    const text = (
      key: string,
      title: string,
      v: (r: LoanProduct) => string,
    ) => ({ key, title, filterable: false, sortable: false, getValue: v });
    return [
      text("code", t("loans.code"), (r) => r.code),
      text("name", t("loans.name"), (r) => r.name),
      text("kind", t("loans.products.kind"), (r) => t(`loans.kinds.${r.kind}`)),
      text("method", t("loans.products.method"), (r) =>
        t(`loans.methods.${r.method}`),
      ),
    ];
  }, [t]);
  return (
    <>
      <ListPage<LoanProduct>
        i18n="loans.products"
        load={listProducts}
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
              {t("loans.products.new")}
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
              {t("loans.edit")}
            </Button>
          ) : null
        }
      />
      {form && (
        <ProductFormModal
          row={form.row}
          onClose={() => setForm(null)}
          onDone={() => void form.reload()}
        />
      )}
    </>
  );
}
