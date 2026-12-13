import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useServerTable, useToast } from "@boilerplate/ui-common";
import type { ListParams, ListResult } from "../api";

type Api<T> = {
  list: (p?: ListParams) => Promise<ListResult<T>>;
  create: (i: Record<string, unknown>) => Promise<T>;
  update: (id: string, i: Record<string, unknown>) => Promise<T>;
  remove: (id: string) => Promise<unknown>;
};

/** Server-driven list state for a CRM resource table: query, paging, save and delete with toasts. */
export function useCrmTable<T extends { id: string }>(api: Api<T>) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const table = useServerTable();
  const [rows, setRows] = useState<T[] | null>(null);
  const [total, setTotal] = useState(0);
  const { query } = table;

  const load = useCallback(async () => {
    try {
      const result = await api.list(query);
      setRows(result.rows);
      setTotal(result.total);
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("crm.loadFailed"), "error");
      setRows([]);
    }
  }, [api, query, showToast, t]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  async function run(
    action: () => Promise<unknown>,
    okKey: string,
  ): Promise<boolean> {
    try {
      await action();
      showToast(t(okKey), "success");
      await load();
      return true;
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("crm.saveFailed"), "error");
      return false;
    }
  }

  return {
    table,
    rows,
    total,
    reload: load,
    save: (id: string | null, input: Record<string, unknown>) =>
      run(() => (id ? api.update(id, input) : api.create(input)), "crm.saved"),
    remove: (id: string) => run(() => api.remove(id), "crm.deleted"),
  };
}
