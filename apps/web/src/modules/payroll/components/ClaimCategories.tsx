import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { addCategory, categories, type Category } from "../api/claims";
import { CategoryLimitModal } from "./CategoryLimitModal";
import { allLedgers } from "../api/payroll";

/** What can be claimed, and the expense each one is booked to. */
export function ClaimCategories() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const load = useCallback(() => Promise.all([categories(), allLedgers()]), []);
  const { data, reload } = useAsyncData(load, failed);
  const [name, setName] = useState("");
  const [ledger, setLedger] = useState("");
  const [limiting, setLimiting] = useState<Category | null>(null);

  async function add() {
    try {
      await addCategory({ name: name.trim(), expenseLedgerId: ledger });
      setName("");
      setLedger("");
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  return (
    <div>
      <h3>{t("payroll.claims.categories")}</h3>
      <div className="flex flex-wrap gap-2">
        {data?.[0].map((c) => (
          <Button
            key={c.id}
            size="sm"
            variant="ghost"
            onClick={() => setLimiting(c)}
          >
            {c.name} · {t("payroll.claims.limits")}
          </Button>
        ))}
      </div>
      {limiting && (
        <CategoryLimitModal
          category={limiting}
          onClose={() => setLimiting(null)}
          onDone={reload}
        />
      )}
      <div className="flex flex-wrap gap-2">
        <input
          aria-label={t("payroll.claims.category")}
          placeholder={t("payroll.claims.category")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <select
          aria-label={t("payroll.claims.expenseLedger")}
          value={ledger}
          onChange={(e) => setLedger(e.target.value)}
        >
          <option value="">{t("payroll.claims.expenseLedger")}</option>
          {data?.[1].map((l) => (
            <option key={l.id} value={l.id}>
              {l.code} {l.name}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          disabled={!name.trim() || !ledger}
          onClick={() => void add()}
        >
          <Plus size={14} aria-hidden="true" />
          {t("payroll.claims.addCategory")}
        </Button>
      </div>
    </div>
  );
}
