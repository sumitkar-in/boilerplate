import { Link } from "react-router-dom";
import { CashBalances } from "../components/bank/CashBalances";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  createBankAccount,
  deleteBankAccount,
  listBankAccounts,
  updateBankAccount,
  type BankAccount,
  type BankAccountInput,
} from "../api/bankAccounts";
import { getSettings } from "../api/settings";
import { BankAccountFormModal } from "../components/bank/BankAccountFormModal";
import { BankOpeningModal } from "../components/bank/BankOpeningModal";
import { bankAccountColumns } from "../components/bank/bankAccountColumns";
import { useBranches } from "../components/branches/useBranches";
import { usePagedList } from "../components/receivables/usePagedList";
import { useCanConfigure } from "../hooks";
import { ExportButtons } from "../components/ExportButtons";

const NO_FILTERS = {} as const;

/** Bank accounts: each has its own ledger, allowed branches and an opening balance. */
export function BankAccountsPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const canConfigure = useCanConfigure();
  const [form, setForm] = useState<{ account: BankAccount | null } | null>(
    null,
  );
  const [opening, setOpening] = useState<BankAccount | null>(null);
  const { branches } = useBranches(true);
  const { data: currency } = useAsyncData(
    useCallback(async () => (await getSettings()).baseCurrency ?? "", []),
    t("accounting.loadFailed"),
  );
  const { table, data, loading, reload } = usePagedList(
    listBankAccounts,
    NO_FILTERS,
    t("accounting.loadFailed"),
  );

  async function run(work: () => Promise<unknown>): Promise<boolean> {
    try {
      await work();
      showToast(t("accounting.bank.saved"), "success");
      await reload();
      return true;
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
      return false;
    }
  }
  const save = (account: BankAccount | null) => (input: BankAccountInput) =>
    run(() =>
      account ? updateBankAccount(account.id, input) : createBankAccount(input),
    );
  const newAccount = () =>
    currency
      ? setForm({ account: null })
      : showToast(t("accounting.documents.noBaseCurrency"), "error");

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.bank.title")}
    >
      <div className="ui-page-body">
        <div className="px-4 py-2">
          <Link className="mr-3 text-sm underline" to="../vouchers?kind=contra">
            {t("accounting.daily.transfer")}
          </Link>
          <ExportButtons
            resource="bank-accounts"
            query={{ search: table.query.search }}
          />
        </div>
        {currency && (
          <div className="px-4 pb-2">
            <CashBalances currency={currency} />
          </div>
        )}
        <AdvancedDataTable<BankAccount>
          data={data?.rows ?? []}
          columns={bankAccountColumns(
            t,
            canConfigure
              ? {
                  onEdit: (account) => setForm({ account }),
                  onOpening: setOpening,
                  onDelete: (a) => void run(() => deleteBankAccount(a.id)),
                }
              : undefined,
          )}
          rowKey={(a) => a.id}
          isLoading={loading}
          emptyMessage={t("accounting.bank.empty")}
          toolbarActions={
            canConfigure ? (
              <Button variant="primary" size="sm" onClick={newAccount}>
                <Plus size={14} aria-hidden="true" />
                {t("accounting.bank.new")}
              </Button>
            ) : undefined
          }
          pagination={{
            page: table.page,
            pageSize: table.pageSize,
            total: data?.total ?? 0,
            onPageChange: table.setPage,
            onPageSizeChange: table.setPageSize,
          }}
        />
      </div>
      {form && currency && (
        <BankAccountFormModal
          account={form.account}
          branches={branches}
          currency={currency}
          onClose={() => setForm(null)}
          onSave={save(form.account)}
        />
      )}
      {opening && (
        <BankOpeningModal account={opening} onClose={() => setOpening(null)} />
      )}
    </section>
  );
}
