import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { minorToDecimal } from "@boilerplate/contracts";
import {
  AsyncBoundary,
  Button,
  Select,
  useAccess,
  useAsyncData,
} from "@boilerplate/ui-common";
import {
  getQuarter,
  markIssued,
  type Quarter,
} from "../api/withholdingReturns";
import { downloadCsv } from "../components/budgets/downloadCsv";
import { ChallanForm } from "../components/tds/ChallanForm";
import { PayeeCard } from "../components/tds/PayeeCard";
import { ReturnTable } from "../components/tds/ReturnTable";
import { TextInput } from "../components/tds/TextInput";
import { useRun } from "../components/tds/useRun";

/** April starts quarter 1; January to March belong to the year before. */
const current = (): Quarter => {
  const now = new Date();
  const month = now.getUTCMonth();
  return {
    kind: "tds",
    year: now.getUTCFullYear() - (month < 3 ? 1 : 0),
    quarter: Math.floor(((month + 9) % 12) / 3) + 1,
  };
};

export function TdsReturnsPage() {
  const { t } = useTranslation();
  const { canWrite, canConfigure } = useAccess();
  const run = useRun();
  const [q, setQ] = useState(current);
  const [chosen, setChosen] = useState<string[]>([]);
  const load = useCallback(() => getQuarter(q), [q]);
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );
  const change = (next: Partial<Quarter>) => {
    setQ({ ...q, ...next });
    setChosen([]);
  };

  function exportRows() {
    downloadCsv(`${q.kind}-${q.year}-Q${q.quarter}.csv`, [
      [
        "payee",
        "pan",
        "section",
        "document",
        "date",
        "base",
        "tax",
        "challan",
        "bankCode",
        "paidOn",
      ],
      ...data!.rows.map((r) => [
        r.party,
        r.pan ?? "",
        r.sectionCode,
        r.number,
        r.date,
        minorToDecimal(r.baseMinor, r.currency),
        minorToDecimal(r.amountMinor, r.currency),
        r.challanNo ?? "",
        r.bankCode ?? "",
        r.paidOn ?? "",
      ]),
    ]);
  }
  async function issue(partyId: string) {
    const issuedOn = new Date().toISOString().slice(0, 10);
    if (await run(() => markIssued({ ...q, partyId, issuedOn })))
      await reload();
  }

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.tdsReturns.title")}
    >
      <div className="flex flex-col gap-4 p-4 text-sm">
        <p>{t("accounting.tdsReturns.hint")}</p>
        <div className="flex flex-wrap items-end gap-3">
          <Select
            label={t("accounting.tdsReturns.kind")}
            value={q.kind}
            options={[
              { value: "tds", label: "TDS" },
              { value: "tcs", label: "TCS" },
            ]}
            onChange={(e) =>
              change({ kind: e.target.value as Quarter["kind"] })
            }
          />
          <TextInput
            label={t("accounting.tdsReturns.year")}
            type="number"
            value={String(q.year)}
            onChange={(v) => change({ year: Number(v) })}
          />
          <Select
            label={t("accounting.tdsReturns.quarter")}
            value={String(q.quarter)}
            options={[1, 2, 3, 4].map((n) => ({
              value: String(n),
              label: `Q${n}`,
            }))}
            onChange={(e) => change({ quarter: Number(e.target.value) })}
          />
          <Button
            variant="ghost"
            disabled={!data?.rows.length}
            onClick={exportRows}
          >
            {t("accounting.budgets.export")}
          </Button>
        </div>
        <AsyncBoundary
          loading={loading}
          error={error}
          onRetry={() => void reload()}
          errorTitle={t("accounting.loadFailed")}
          retryLabel={t("accounting.documents.retry")}
        >
          {data && (
            <ReturnTable
              report={data}
              chosen={chosen}
              onToggle={(id) =>
                setChosen((list) =>
                  list.includes(id)
                    ? list.filter((x) => x !== id)
                    : [...list, id],
                )
              }
              onIssue={canConfigure ? (id) => void issue(id) : undefined}
            />
          )}
          {canWrite && data && chosen.length > 0 && (
            <ChallanForm
              kind={q.kind}
              currency={data.rows[0].currency}
              voucherIds={chosen}
              onDone={() => {
                setChosen([]);
                void reload();
              }}
            />
          )}
        </AsyncBoundary>
        <PayeeCard canEdit={canConfigure} />
      </div>
    </section>
  );
}
