import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Modal,
  MoneyDisplay,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  listCandidates,
  matchLine,
  type Candidate,
  type StatementLine,
} from "../../api/reconciliation";

type Props = {
  bankAccountId: string;
  line: StatementLine;
  currency: string;
  onClose: () => void;
  onMatched: () => void;
};

const keyOf = (c: Candidate) => `${c.voucherId}:${c.lineNo}`;

/** Pick the entries that make up one statement line; Match is offered only when they add up to it. */
export function MatchDialog({
  bankAccountId,
  line,
  currency,
  onClose,
  onMatched,
}: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const attempt = useRef(`match-${crypto.randomUUID()}`);
  const { data } = useAsyncData(
    useCallback(
      () => listCandidates(bankAccountId, line.id),
      [bankAccountId, line.id],
    ),
    t("accounting.loadFailed"),
  );
  const chosen = (data ?? []).filter((c) => picked.has(keyOf(c)));
  const total = chosen.reduce((s, c) => s + BigInt(c.amountMinor), 0n);
  const money = (minor: string) => (
    <MoneyDisplay minorUnits={minor} currency={currency} />
  );

  function toggle(key: string) {
    const next = new Set(picked);
    if (!next.delete(key)) next.add(key);
    setPicked(next);
  }

  async function save() {
    setSaving(true);
    try {
      await matchLine(
        line.id,
        chosen.map(({ voucherId, lineNo }) => ({ voucherId, lineNo })),
        attempt.current,
      );
      onMatched();
    } catch (e) {
      attempt.current = `match-${crypto.randomUUID()}`;
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("accounting.reconciliation.matchTitle")}
      footer={
        <Button
          variant="primary"
          isLoading={saving}
          disabled={!chosen.length || total !== BigInt(line.amountMinor)}
          onClick={() => void save()}
        >
          {t("accounting.reconciliation.match")}
        </Button>
      }
    >
      <p className="text-sm">
        {line.lineDate} {line.description}: {money(line.amountMinor)} ·{" "}
        {t("accounting.reconciliation.selected")}: {money(total.toString())}
      </p>
      <div className="overflow-x-auto">
        <table className="ui-table">
          <tbody>
            {data?.map((c) => (
              <tr key={keyOf(c)}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={c.number}
                    checked={picked.has(keyOf(c))}
                    onChange={() => toggle(keyOf(c))}
                  />
                </td>
                <td>{c.voucherDate}</td>
                <td>
                  {c.number} {c.narration}
                </td>
                <td className="text-right">{money(c.amountMinor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data?.length === 0 && (
        <p>{t("accounting.reconciliation.noCandidates")}</p>
      )}
    </Modal>
  );
}
