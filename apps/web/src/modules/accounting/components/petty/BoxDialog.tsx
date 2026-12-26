import { useCallback, useRef, useState } from "react";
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
import {
  countBox,
  createBox,
  replenishBox,
  type PettyCashBox,
} from "../../api/pettyCash";

export type BoxAction = "create" | "replenish" | "count";
type Props = {
  action: BoxAction;
  box?: PettyCashBox;
  onClose: () => void;
  onDone: () => void;
};

/** Opening a box, topping it up, or recording what was counted in it. */
export function BoxDialog({ action, box, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [ledgerId, setLedger] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const key = useRef(`petty-${crypto.randomUUID()}`);
  const load = useCallback(
    async () => ({
      currency: (await getPeriods()).baseCurrency,
      ledgers: (await listLedgers()).rows.filter(
        (l) => l.nature === "asset" && !l.isSystem && l.id !== box?.ledgerId,
      ),
    }),
    [box?.ledgerId],
  );
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );

  async function save() {
    setBusy(true);
    try {
      if (action === "create")
        await createBox({ name: name.trim(), ledgerId, floatMinor: amount });
      else if (action === "replenish")
        await replenishBox(box!.id, {
          date,
          fromLedgerId: ledgerId,
          amountMinor: amount && amount !== "0" ? amount : undefined,
          idempotencyKey: key.current,
        });
      else
        await countBox(box!.id, {
          date,
          countedMinor: amount || "0",
          idempotencyKey: key.current,
        });
      showToast(t("accounting.petty.done"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.drafts.failed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }
  const ready =
    (action === "count" || ledgerId !== "") &&
    (action !== "create" || (name.trim() !== "" && amount !== ""));

  return (
    <Modal isOpen onClose={onClose} title={t(`accounting.petty.${action}`)}>
      <AsyncBoundary
        loading={loading}
        error={error}
        onRetry={() => void reload()}
        errorTitle={t("accounting.loadFailed")}
        retryLabel={t("accounting.documents.retry")}
      >
        {data?.currency && (
          <div className="flex flex-col gap-3 text-sm">
            {action === "create" && (
              <label>
                {t("accounting.recurring.name")}
                <input
                  className="ui-input"
                  value={name}
                  maxLength={120}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}
            {action !== "create" && (
              <label>
                {t("accounting.documents.date")}
                <input
                  type="date"
                  className="ui-input"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
            )}
            {action !== "count" && (
              <label>
                {t(
                  `accounting.petty.${action === "create" ? "ledger" : "from"}`,
                )}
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
            )}
            <MoneyInput
              label={t(`accounting.petty.amount.${action}`)}
              currency={data.currency}
              value={amount}
              onChange={setAmount}
            />
            <div>
              <Button
                variant="primary"
                disabled={busy || !ready}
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
