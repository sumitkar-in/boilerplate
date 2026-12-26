import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AsyncBoundary,
  Button,
  Modal,
  MoneyInput,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { getPeriods } from "../../api";
import { listLedgers } from "../../api/documents";
import { saveBudget, type BudgetLine } from "../../api/budgets";
import { spread, type Spread } from "./periods";

const SPREADS: Spread[] = ["annual", "quarterly", "monthly"];
type Props = { onClose: () => void; onSaved: () => void };

/** A new budget: a yearly amount per account, cut into the chosen periods. */
export function BudgetForm({ onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [yearStart, setYearStart] = useState("");
  const [ledgerId, setLedger] = useState("");
  const [amount, setAmount] = useState("");
  const [how, setHow] = useState<Spread>("monthly");
  const [lines, setLines] = useState<BudgetLine[]>([]);
  const load = useCallback(
    async () => ({
      currency: (await getPeriods()).baseCurrency,
      ledgers: (await listLedgers()).rows.filter(
        (l) => !l.isSystem && l.nature !== "equity" && l.nature !== "liability",
      ),
    }),
    [],
  );
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );
  const name_ = (id: string) => data?.ledgers.find((l) => l.id === id)?.name;
  const added = [...new Set(lines.map((l) => l.ledgerId))];

  function add() {
    setLines([
      ...lines.filter((l) => l.ledgerId !== ledgerId),
      ...spread(ledgerId, yearStart, amount, how),
    ]);
    setLedger("");
    setAmount("");
  }
  async function save() {
    try {
      await saveBudget(null, {
        name: name.trim(),
        fiscalYearStart: yearStart,
        lines,
      });
      showToast(t("accounting.petty.done"), "success");
      onSaved();
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.drafts.failed"),
        "error",
      );
    }
  }

  return (
    <Modal isOpen onClose={onClose} title={t("accounting.budgets.create")}>
      <AsyncBoundary
        loading={loading}
        error={error}
        onRetry={() => void reload()}
        errorTitle={t("accounting.loadFailed")}
        retryLabel={t("accounting.documents.retry")}
      >
        {data?.currency && (
          <div className="flex flex-col gap-3 text-sm">
            <label>
              {t("accounting.recurring.name")}
              <input
                className="ui-input"
                value={name}
                maxLength={120}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              {t("accounting.budgets.yearStart")}
              <input
                type="date"
                className="ui-input"
                value={yearStart}
                onChange={(e) => setYearStart(e.target.value)}
              />
            </label>
            <fieldset className="flex flex-wrap items-end gap-2">
              <label>
                {t("accounting.documents.ledger")}
                <select
                  className="ui-input"
                  value={ledgerId}
                  onChange={(e) => setLedger(e.target.value)}
                >
                  <option value="">
                    {t("accounting.documents.selectLedger")}
                  </option>
                  {data.ledgers.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} {l.name}
                    </option>
                  ))}
                </select>
              </label>
              <MoneyInput
                label={t("accounting.budgets.yearAmount")}
                currency={data.currency}
                value={amount}
                onChange={setAmount}
              />
              <label>
                {t("accounting.budgets.spread")}
                <select
                  className="ui-input"
                  value={how}
                  onChange={(e) => setHow(e.target.value as Spread)}
                >
                  {SPREADS.map((s) => (
                    <option key={s} value={s}>
                      {t(`accounting.budgets.spreads.${s}`)}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                size="sm"
                variant="outline"
                disabled={!ledgerId || !amount || !yearStart}
                onClick={add}
              >
                {t("accounting.documents.addItem")}
              </Button>
            </fieldset>
            <ul>
              {added.map((id) => (
                <li key={id}>{name_(id)}</li>
              ))}
            </ul>
            <div>
              <Button
                variant="primary"
                disabled={!name.trim() || !yearStart || lines.length === 0}
                onClick={() => void save()}
              >
                {t("accounting.entries.save")}
              </Button>
            </div>
          </div>
        )}
      </AsyncBoundary>
    </Modal>
  );
}
