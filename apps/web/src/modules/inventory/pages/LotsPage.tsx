import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  Button,
  DateInput,
  Input,
  Modal,
  MoneyDisplay,
  MoneyInput,
  StatusPill,
  useAccess,
  useAsyncData,
  useServerTable,
  useToast,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { listLots, updateLot, type LotRow } from "../api/lots";
import { textColumn } from "../components/masterColumns";

export function LotsPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canConfigure } = useAccess();
  const table = useServerTable();
  const load = useCallback(
    () =>
      listLots({
        search: table.search.trim() || undefined,
        limit: table.pageSize,
        offset: (table.page - 1) * table.pageSize,
      }),
    [table.page, table.pageSize, table.search],
  );
  const { data, loading, reload } = useAsyncData(
    load,
    t("inventory.loadFailed"),
  );
  const [editing, setEditing] = useState<LotRow | null>(null);
  const [salePriceMinor, setSalePriceMinor] = useState("");
  const [mfgDate, setMfgDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const openEdit = useCallback((row: LotRow) => {
    setEditing(row);
    setSalePriceMinor(row.salePriceMinor ?? "");
    setMfgDate(row.mfgDate ?? "");
    setExpiryDate(row.expiryDate ?? "");
    setNotes(row.notes ?? "");
  }, []);

  async function saveEdit() {
    if (!editing) return;
    setSaving(true);
    try {
      await updateLot(editing.id, {
        salePriceMinor: salePriceMinor || null,
        mfgDate: mfgDate || null,
        expiryDate: expiryDate || null,
        notes: notes.trim() || null,
      });
      showToast(t("inventory.saved"), "success");
      setEditing(null);
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("inventory.loadFailed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  const columns = useMemo<AdvancedTableColumn<LotRow>[]>(() => {
    const base: AdvancedTableColumn<LotRow>[] = [
      textColumn("lotNo", t("inventory.lots.lotNo"), (r) => r.lotNo),
      textColumn("sku", t("inventory.items.sku"), (r) => r.sku),
      textColumn("item", t("inventory.name"), (r) => r.itemName),
      textColumn("tracking", t("inventory.items.tracking"), (r) =>
        t(`inventory.items.trackings.${r.tracking}`),
      ),
      {
        key: "expiryDate",
        title: t("inventory.lots.expiryDate"),
        filterable: false,
        sortable: false,
        getValue: (r) => r.expiryDate ?? "",
        render: (r) =>
          r.expiryDate ? (
            <StatusPill label={r.expiryDate} tone="neutral" dot={false} />
          ) : (
            "—"
          ),
      },
      textColumn(
        "qty",
        t("inventory.stock.quantity"),
        (r) => `${r.qtyOnHand} ${r.unit}`,
      ),
      {
        key: "salePrice",
        title: t("inventory.items.salePrice"),
        filterable: false,
        sortable: false,
        getValue: (r) => r.salePriceMinor ?? "",
        render: (r) =>
          r.salePriceMinor ? (
            <MoneyDisplay minorUnits={r.salePriceMinor} currency="INR" />
          ) : (
            "—"
          ),
      },
    ];
    if (canConfigure) {
      base.push({
        key: "actions",
        title: "",
        filterable: false,
        sortable: false,
        getValue: () => "",
        render: (r) => (
          <Button size="sm" variant="ghost" onClick={() => openEdit(r)}>
            {t("inventory.edit")}
          </Button>
        ),
      });
    }
    return base;
  }, [canConfigure, openEdit, t]);

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("inventory.tabs.lots")}
    >
      <div className="ui-page-body">
        <AdvancedDataTable<LotRow>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t("inventory.lots.empty")}
          searchPlaceholder={t("inventory.search")}
          searchValue={table.search}
          onSearchChange={table.setSearch}
          pagination={{
            page: table.page,
            pageSize: table.pageSize,
            total: data?.total ?? 0,
            onPageChange: table.setPage,
            onPageSizeChange: table.setPageSize,
          }}
        />
      </div>
      <Modal
        isOpen={editing !== null}
        onClose={() => setEditing(null)}
        title={
          editing
            ? `${editing.lotNo} · ${editing.itemName}`
            : t("inventory.tabs.lots")
        }
        maxWidth="520px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              {t("inventory.cancel")}
            </Button>
            <Button
              variant="primary"
              disabled={saving}
              onClick={() => void saveEdit()}
            >
              {t("inventory.save")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 [&_.ui-field]:mb-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DateInput
              label={t("inventory.lots.mfgDate")}
              value={mfgDate}
              onChange={setMfgDate}
            />
            <DateInput
              label={t("inventory.lots.expiryDate")}
              value={expiryDate}
              onChange={setExpiryDate}
            />
          </div>
          <MoneyInput
            label={t("inventory.items.salePrice")}
            value={salePriceMinor}
            currency="INR"
            onChange={setSalePriceMinor}
          />
          <Input
            label={t("inventory.counts.narration")}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </Modal>
    </section>
  );
}
