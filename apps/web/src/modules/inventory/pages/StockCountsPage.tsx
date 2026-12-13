import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import {
  Button,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { warehouses } from "../api/masters";
import { listCountSheets, type CountSheet } from "../api/stock";
import {
  CountDialogs,
  type CountDialog,
  type Reload,
} from "../components/CountDialogs";
import { StockListPage } from "../components/StockListPage";
import { textColumn } from "../components/masterColumns";

export function StockCountsPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const failed = t("inventory.loadFailed");
  const { data: houses } = useAsyncData(warehouses.all, failed);
  const [dialog, setDialog] = useState<CountDialog | null>(null);
  const columns = useMemo(() => {
    const name = new Map((houses ?? []).map((w) => [w.id, w.name]));
    return [
      textColumn<CountSheet>(
        "date",
        t("inventory.counts.date"),
        (r) => r.sheetDate,
      ),
      textColumn<CountSheet>(
        "warehouse",
        t("inventory.stock.warehouse"),
        (r) => name.get(r.warehouseId) ?? "",
      ),
      textColumn<CountSheet>("status", t("inventory.status"), (r) =>
        t(`inventory.counts.statuses.${r.status}`, { defaultValue: r.status }),
      ),
      textColumn<CountSheet>(
        "narration",
        t("inventory.counts.narration"),
        (r) => r.narration ?? "",
      ),
    ];
  }, [houses, t]);

  async function run(work: () => Promise<unknown>, reload: Reload) {
    try {
      await work();
      showToast(t("inventory.saved"), "success");
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
    setDialog(null);
  }
  const act = (kind: "lines" | "post" | "delete", label: string) =>
    function Action(r: CountSheet, reload: Reload) {
      return (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setDialog({ kind, sheet: r, reload })}
        >
          {label}
        </Button>
      );
    };
  const enter = act("lines", t("inventory.counts.enter"));
  const post = act("post", t("inventory.counts.post"));
  const remove = act("delete", t("inventory.delete"));

  return (
    <>
      <StockListPage<CountSheet>
        i18n="inventory.counts"
        load={listCountSheets}
        columns={columns}
        rowKey={(r) => r.id}
        toolbar={(reload) =>
          canConfigure ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setDialog({ kind: "new", reload })}
            >
              <Plus size={14} aria-hidden="true" />
              {t("inventory.counts.new")}
            </Button>
          ) : undefined
        }
        actions={(r, reload) =>
          canConfigure && r.status === "open" ? (
            <>
              {enter(r, reload)}
              {post(r, reload)}
              {remove(r, reload)}
            </>
          ) : null
        }
      />
      {dialog && (
        <CountDialogs
          dialog={dialog}
          houses={houses ?? []}
          run={run}
          close={() => setDialog(null)}
        />
      )}
    </>
  );
}
