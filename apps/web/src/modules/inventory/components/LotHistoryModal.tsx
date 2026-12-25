import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Modal, useAsyncData } from "@boilerplate/ui-common";
import { getLotHistory, type LotRow } from "../api/lots";

/** Everywhere one serial, IMEI or batch has been: newest first. */
export function LotHistoryModal({
  lot,
  onClose,
}: {
  lot: LotRow;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const load = useCallback(() => getLotHistory(lot.id), [lot.id]);
  const { data, loading } = useAsyncData(load, t("inventory.loadFailed"));
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("inventory.lots.historyOf", {
        number: [lot.lotNo, lot.imei2].filter(Boolean).join(" / "),
      })}
      maxWidth="640px"
    >
      <p className="text-sm opacity-70">{lot.item}</p>
      {!loading && (data ?? []).length === 0 && (
        <p className="mt-3 text-sm">{t("inventory.lots.noHistory")}</p>
      )}
      <ul className="mt-3 divide-y divide-[var(--border)]">
        {(data ?? []).map((m, i) => (
          <li key={i} className="flex justify-between gap-3 py-2 text-sm">
            <div>
              <div className="font-medium">{m.narration ?? m.number}</div>
              <div className="text-xs opacity-70">
                {m.date} · {m.number} · {m.warehouse}
              </div>
            </div>
            <span className="tabular-nums">
              {m.quantity.startsWith("-") ? m.quantity : `+${m.quantity}`}
            </span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
