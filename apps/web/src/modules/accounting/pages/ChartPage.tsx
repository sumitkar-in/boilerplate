import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ChartOfAccountsToolbar,
  ChartOfAccountsTree,
  useToast,
  type AccountNature,
} from "@boilerplate/ui-common";
import {
  seedDefaultChart,
} from "../api";
import { useCanConfigure } from "../hooks";
import { useChart } from "../components/chart/useChart";
import { toTreeNodes } from "../components/chartRows";
import { chartLabels } from "../components/chart/chartLabels";
import { ChartCsvActions } from "../components/chart/ChartCsvActions";
import {
  LedgerActionDialog,
  type LedgerAction,
} from "../components/chart/LedgerActionDialog";
import { LedgerRowActions } from "../components/chart/LedgerRowActions";
import { chartLedgers } from "../components/chart/chartLedgers";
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
  const { tree, balances, load } = useChart();
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [nature, setNature] = useState<AccountNature | "">("");
  const [defaultExpanded, setDefaultExpanded] = useState(false);
  const [treeKey, setTreeKey] = useState(0);
  const [form, setForm] = useState<ChartForm | null>(null);
  const [action, setAction] = useState<LedgerAction | null>(null);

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
        ledgerActions={(row) =>
          canConfigure && (
            <LedgerRowActions
              row={row}
              onPick={(kind, id) => {
                const ledger = chartLedgers(tree ?? []).find((l) => l.id === id);
                if (ledger) setAction({ kind, ledger });
              }}
            />
          )
        }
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
      {action && tree && (
        <LedgerActionDialog
          action={action}
          ledgers={chartLedgers(tree)}
          currency={balances?.currency ?? null}
          onClose={() => setAction(null)}
          onDone={() => void load()}
        />
      )}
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
