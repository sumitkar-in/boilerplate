import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AsyncBoundary,
  Input,
  Select,
  useAsyncData,
} from "@boilerplate/ui-common";
import { getAgeing, type Direction } from "../api/receivables";
import { AgeingTable } from "../components/receivables/AgeingTable";
import { BranchFilterSelect } from "../components/branches/BranchFilterSelect";
import { ExportButtons } from "../components/ExportButtons";
import { PartySelect } from "../components/receivables/PartySelect";

/** Mirrors the server rule: up to 6 ascending whole numbers of days, each from 1 to 3650. */
function validEdges(raw: string): boolean {
  if (!EDGES.test(raw.trim())) return false;
  const n = raw.split(",").map((x) => Number(x.trim()));
  return n.every((e, i) => e >= 1 && e <= 3650 && (i === 0 || e > n[i - 1]));
}

const EDGES = /^\d{1,4}(\s*,\s*\d{1,4}){0,5}$/;

/** Who owes what, by days past due, as of a date. Computed on the server from bills and allocations. */
export function AgeingPage() {
  const { t } = useTranslation();
  const [direction, setDirection] = useState<Direction>("receivable");
  const [asOf, setAsOf] = useState("");
  const [edges, setEdges] = useState("");
  const [branchId, setBranchId] = useState("");
  const [partyId, setPartyId] = useState("");
  const badEdges = edges.trim() !== "" && !validEdges(edges);
  const query = useMemo(
    () => ({
      direction,
      asOf: asOf || undefined,
      branchId: branchId || undefined,
      edges: edges.trim() && !badEdges ? edges.replace(/\s/g, "") : undefined,
      partyId: partyId || undefined,
    }),
    [direction, asOf, edges, badEdges, partyId, branchId],
  );
  const load = useCallback(() => getAgeing(query), [query]);
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );

  return (
    <section
      className="flex flex-col gap-4"
      aria-label={t("accounting.tabs.ageing")}
    >
      <div className="flex flex-wrap items-end gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 [&_.ui-field]:mb-0!">
        <div className="w-full md:w-36">
          <Select
            label={t("accounting.bills.direction")}
            value={direction}
            options={[
              { value: "receivable", label: t("accounting.bills.receivable") },
              { value: "payable", label: t("accounting.bills.payable") },
            ]}
            onChange={(e) => setDirection(e.target.value as Direction)}
          />
        </div>
        <div className="w-full md:w-40">
          <Input
            type="date"
            label={t("accounting.ageing.asOf")}
            value={asOf}
            onChange={(e) => setAsOf(e.target.value)}
          />
        </div>
        <div className="w-full md:w-44">
          <Input
            label={t("accounting.ageing.edges")}
            value={edges}
            placeholder="30,60,90"
            error={badEdges ? t("accounting.ageing.edgesInvalid") : undefined}
            onChange={(e) => setEdges(e.target.value)}
          />
        </div>
        <BranchFilterSelect value={branchId} onChange={setBranchId} />
        <PartySelect
          className="min-w-60"
          value={partyId}
          onChange={setPartyId}
        />
      </div>
      <ExportButtons resource="ageing" query={query} />
      <AsyncBoundary
        loading={loading && !data}
        error={error}
        onRetry={() => void reload()}
        errorTitle={t("accounting.loadFailed")}
        empty={data?.rows.length === 0}
        emptyTitle={t("accounting.ageing.empty")}
      >
        {data && <AgeingTable data={data} />}
      </AsyncBoundary>
    </section>
  );
}
