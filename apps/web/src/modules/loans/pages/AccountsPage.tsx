import { LoanOverview } from "../components/LoanOverview";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button, useAccess } from "@boilerplate/ui-common";
import { listAccounts, type LoanAccount } from "../api/loans";
import { AccountFormModal } from "../components/AccountFormModal";
import { ListPage } from "../components/ListPage";
import { money, percent } from "../components/money";

export function AccountsPage() {
  const { t, i18n } = useTranslation();
  const { canConfigure } = useAccess();
  const navigate = useNavigate();
  const [form, setForm] = useState<(() => Promise<unknown>) | null>(null);
  const columns = useMemo(() => {
    const text = (
      key: string,
      title: string,
      v: (r: LoanAccount) => string,
    ) => ({ key, title, filterable: false, sortable: false, getValue: v });
    return [
      text("accountNo", t("loans.accounts.accountNo"), (r) => r.accountNo),
      text("partyRef", t("loans.accounts.party"), (r) => r.partyRef),
      text("principal", t("loans.accounts.principal"), (r) =>
        money(r.principalMinor, r.currency, i18n.language),
      ),
      text("rate", t("loans.accounts.rate"), (r) => percent(r.rateBp)),
      text("outstanding", t("loans.accounts.outstanding"), (r) =>
        money(r.outstandingMinor, r.currency, i18n.language),
      ),
      text("status", t("loans.status"), (r) => t(`loans.statuses.${r.status}`)),
    ];
  }, [t, i18n.language]);
  return (
    <>
      <LoanOverview />
      <ListPage<LoanAccount>
        i18n="loans.accounts"
        load={listAccounts}
        columns={columns}
        rowKey={(r) => r.id}
        toolbar={(reload) =>
          canConfigure ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setForm(() => reload)}
            >
              <Plus size={14} aria-hidden="true" />
              {t("loans.accounts.new")}
            </Button>
          ) : undefined
        }
        actions={(row) => (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => navigate(`/loans/accounts/${row.id}`)}
          >
            {t("loans.open")}
          </Button>
        )}
      />
      {form && (
        <AccountFormModal
          onClose={() => setForm(null)}
          onDone={() => void form()}
        />
      )}
    </>
  );
}
