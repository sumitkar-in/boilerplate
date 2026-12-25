import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ChartOfAccountsToolbar,
  ChartOfAccountsTree,
  useToast,
  type AccountNature,
} from "@boilerplate/ui-common";
import {
  getChartBalances,
  getChartTree,
  seedDefaultChart,
  type ChartBalances,
  type ChartNode,
} from "../api";
import { useCanConfigure } from "../hooks";
import { toTreeNodes } from "../components/chartRows";
import { chartLabels } from "../components/chart/chartLabels";
import { ChartCsvActions } from "../components/chart/ChartCsvActions";
import { ChartEmpty } from "../components/chart/ChartEmpty";
import { ledgerLink } from "../components/statements/ledgerLink";
import {
  ChartFormHost,
  type ChartForm,
} from "../components/chart/ChartFormHost";

/** Chart of accounts: groups with their child groups and ledgers; installs the default chart on an empty tenant. */
export function ChartPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const canConfigure = useCanConfigure();
  const [tree, setTree] = useState<ChartNode[] | null>(null);
  const [balances, setBalances] = useState<ChartBalances | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [nature, setNature] = useState<AccountNature | "">("");
  const [defaultExpanded, setDefaultExpanded] = useState(false);
  const [treeKey, setTreeKey] = useState(0);
  const [form, setForm] = useState<ChartForm | null>(null);

  const load = useCallback(async () => {
    try {
      setTree(await getChartTree());
      // The columns are left out for someone who may not read reports.
      setBalances(await getChartBalances().catch(() => null));
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
      setTree([]);
    }
  }, [showToast, t]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  async function install() {
    setBusy(true);
    try {
      await seedDefaultChart();
      showToast(t("accounting.chart.installed"), "success");
      await load();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  if (tree && tree.length === 0) {
    return (
      <ChartEmpty
        canConfigure={canConfigure}
        busy={busy}
        onInstall={() => void install()}
      />
    );
  }

  const labels = chartLabels(t);
  const { natures } = labels;

  return (
    <section
      className="flex flex-col gap-4"
      aria-label={t("accounting.chart.title")}
    >
      <ChartOfAccountsToolbar
        search={search}
        onSearchChange={setSearch}
        canConfigure={canConfigure}
        onNewGroup={() => setForm({ kind: "group" })}
        onNewLedger={() => setForm({ kind: "ledger" })}
        nature={nature}
        onNatureChange={setNature}
        onExpandAll={() => {
          setDefaultExpanded(true);
          setTreeKey((k) => k + 1);
        }}
        onCollapseAll={() => {
          setDefaultExpanded(false);
          setTreeKey((k) => k + 1);
        }}
        labels={{
          natures,
          newGroup: t("accounting.chart.newGroup"),
          newLedger: t("accounting.chart.newLedger"),
        }}
      />
      <ChartCsvActions canImport={canConfigure} onImported={() => void load()} />
      <ChartOfAccountsTree
        key={treeKey}
        nodes={toTreeNodes(tree ?? [], balances)}
        currency={balances?.currency ?? undefined}
        onDuplicate={(r) => setForm({ kind: "ledger", copyOf: r.id })}
        search={search}
        canConfigure={canConfigure}
        onAddChild={(p) => setForm({ kind: "ledger", groupId: p.id })}
        onEditAccount={(r) => setForm({ kind: r.kind, id: r.id })}
        onViewTransactions={(r) => navigate(ledgerLink(r.id, {}))}
        natureFilter={nature}
        defaultExpanded={defaultExpanded || Boolean(search.trim() || nature)}
        labels={labels}
      />
      {form && tree && (
        <ChartFormHost
          form={form}
          tree={tree}
          onClose={() => setForm(null)}
          onSaved={() => void load()}
        />
      )}
    </section>
  );
}
