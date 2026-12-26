import { DuplicatesCard } from "../components/reconciliation/DuplicatesCard";
import { ExportButtons } from "../components/ExportButtons";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { EmptyState, ErrorState, Input, Select } from "@boilerplate/ui-common";
import { getReconciliation } from "../api/reconciliation";
import { useBankAccounts } from "../components/bank/useBankAccounts";
import { ImportCard } from "../components/reconciliation/ImportCard";
import { StatementLines } from "../components/reconciliation/StatementLines";
import { SuggestionsCard } from "../components/reconciliation/SuggestionsCard";
import { SummaryCard } from "../components/reconciliation/SummaryCard";
import { useReport } from "../components/statements/useReport";
import { useCanConfigure } from "../hooks";

/** Match a bank account's statement to the books and see what explains the difference. */
export function ReconciliationPage() {
  const { t } = useTranslation();
  const canEdit = useCanConfigure();
  const accounts = useBankAccounts();
  const [accountId, setAccountId] = useState("");
  const [asOf, setAsOf] = useState("");
  const [version, setVersion] = useState(0);
  const account = accounts.find((a) => a.id === accountId);
  const load = useCallback(
    async () =>
      accountId
        ? getReconciliation({
            bankAccountId: accountId,
            ...(asOf && { asOf }),
          })
        : null,
    // `version` reloads the figures after an import or a match.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [accountId, asOf, version],
  );
  const { data, error, reload } = useReport(load);
  const bump = () => setVersion((v) => v + 1);

  return (
    <section
      className="flex flex-col gap-4"
      aria-label={t("accounting.reconciliation.title")}
    >
      <div className="ui-form ui-form--inline">
        <Select
          label={t("accounting.reconciliation.account")}
          value={accountId}
          options={[
            { value: "", label: t("accounting.reconciliation.pickAccount") },
            ...accounts.map((a) => ({
              value: a.id,
              label: `${a.name} ••${a.accountLast4}`,
            })),
          ]}
          onChange={(e) => setAccountId(e.target.value)}
        />
        <Input
          type="date"
          label={t("accounting.statements.asOf")}
          value={asOf}
          onChange={(e) => setAsOf(e.target.value)}
        />
      </div>
      {error && <ErrorState title={error} onRetry={() => void reload()} />}
      {!account && (
        <EmptyState title={t("accounting.reconciliation.pickAccount")} />
      )}
      {account && (
        <>
          {data && <SummaryCard report={data} />}
          {canEdit && (
            <ImportCard
              key={account.id}
              bankAccountId={account.id}
              currency={account.currency}
              onImported={bump}
            />
          )}
          <DuplicatesCard key={`duplicates:${account.id}:${version}`} bankAccountId={account.id} currency={account.currency} />
          <ExportButtons resource="statement-lines" query={{ bankAccountId: account.id, status: "unmatched" }} />
          <SuggestionsCard
            key={`suggestions:${account.id}:${version}`}
            bankAccountId={account.id}
            currency={account.currency}
            canEdit={canEdit}
            onChanged={bump}
          />
          <StatementLines
            key={`${account.id}:${version}`}
            bankAccountId={account.id}
            currency={account.currency}
            canEdit={canEdit}
            onChanged={bump}
          />
        </>
      )}
    </section>
  );
}
