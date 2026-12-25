import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData, useToast } from "@boilerplate/ui-common";
import { useIdempotentKey } from "../../../../core/hooks/useIdempotentKey";
import {
  createReturn,
  previewReturn,
  returnSource,
  type ReturnKind,
  type ReturnLineInput,
} from "../../api/returns";
import { useServerTotals } from "../useServerTotals";

const today = () => new Date().toISOString().slice(0, 10);

export type Entry = { quantity: string; lotId?: string };

/** The draft of a return against one bill or purchase, its server totals, and posting it. */
export function useReturn(kind: ReturnKind, id: string) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const keyFor = useIdempotentKey(`${kind}-return`);
  const loadSource = useCallback(() => returnSource(kind, id), [kind, id]);
  const { data: source } = useAsyncData(loadSource, t("retail.failed"));
  const [entries, setEntries] = useState<Record<number, Entry[]>>({});
  const [date, setDate] = useState(today());
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const lines: ReturnLineInput[] = Object.entries(entries).flatMap(
    ([lineNo, rows]) =>
      rows
        .filter((e) => Number(e.quantity) > 0)
        .map((e) => ({
          lineNo: Number(lineNo),
          quantity: e.quantity,
          ...(e.lotId ? { lotId: e.lotId } : {}),
        })),
  );
  const price = useCallback(
    (key: string) => previewReturn(kind, id, JSON.parse(key)),
    [kind, id],
  );
  const totals = useServerTotals(
    lines.length ? JSON.stringify(lines) : null,
    price,
  );

  async function submit(extra: {
    refunds?: Array<{ modeId: string; amountMinor: string }>;
    warehouseId?: string;
  }) {
    setSaving(true);
    try {
      const body = {
        returnDate: date,
        reason: reason.trim(),
        lines,
        ...extra,
      };
      const done = await createReturn(kind, id, {
        ...body,
        idempotencyKey: keyFor(body),
      });
      showToast(t("retail.returns.posted", { number: done.number }), "success");
      return true;
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("retail.failed"), "error");
      return false;
    } finally {
      setSaving(false);
    }
  }

  return {
    source,
    lines,
    entries,
    setEntries,
    date,
    setDate,
    reason,
    setReason,
    totals,
    submit,
    canPost: !!totals && reason.trim().length >= 3 && !saving,
  };
}
