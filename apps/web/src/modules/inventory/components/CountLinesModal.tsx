import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Modal, useAsyncData, useToast } from "@boilerplate/ui-common";
import { chosenTotal } from "../../../core/lots";
import { getCountSheet, saveCountLines, type CountLine } from "../api/stock";
import { CountLots } from "./CountLots";
import { savedCount } from "./savedCount";

/** Enter what was counted for each line of an open sheet. An empty box means not counted yet. */
export function CountLinesModal({
  sheetId,
  onClose,
  onDone,
}: {
  sheetId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("inventory.loadFailed");
  const load = useCallback(() => getCountSheet(sheetId), [sheetId]);
  const { data } = useAsyncData(load, failed);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [units, setUnits] = useState<
    Record<string, Record<string, string> | null>
  >({});
  const unitsOf = (l: CountLine) =>
    l.itemId in units ? units[l.itemId] : savedCount(l);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!data) return;
    setSaving(true);
    try {
      await saveCountLines(
        sheetId,
        data.lines.map((l) => {
          if (l.lots.length > 0) {
            const found = unitsOf(l);
            return found === null
              ? { itemId: l.itemId, countedQty: null }
              : {
                  itemId: l.itemId,
                  countedQty: chosenTotal(found),
                  lots: Object.entries(found).map(([lotId, countedQty]) => ({
                    lotId,
                    countedQty,
                  })),
                };
          }
          const v = (typed[l.itemId] ?? l.countedQty ?? "").trim();
          return { itemId: l.itemId, countedQty: v === "" ? null : v };
        }),
      );
      showToast(t("inventory.saved"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("inventory.counts.enter")}
      maxWidth="48rem"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("inventory.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={saving || !data}
            onClick={() => void save()}
          >
            {t("inventory.save")}
          </Button>
        </>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left">
              <th>{t("inventory.name")}</th>
              <th>{t("inventory.counts.system")}</th>
              <th>{t("inventory.counts.counted")}</th>
              <th>{t("inventory.counts.variance")}</th>
            </tr>
          </thead>
          <tbody>
            {(data?.lines ?? []).map((l) => (
              <tr key={l.itemId}>
                <td>
                  {l.sku} {l.item}
                </td>
                <td>
                  {l.systemQty} {l.unit}
                </td>
                <td>
                  {l.lots.length > 0 ? (
                    <CountLots
                      line={l}
                      value={unitsOf(l)}
                      onChange={(v) => setUnits({ ...units, [l.itemId]: v })}
                    />
                  ) : (
                    <input
                      className="ui-input"
                      aria-label={`${t("inventory.counts.counted")} ${l.item}`}
                      inputMode="decimal"
                      value={typed[l.itemId] ?? l.countedQty ?? ""}
                      onChange={(e) =>
                        setTyped({ ...typed, [l.itemId]: e.target.value })
                      }
                    />
                  )}
                </td>
                <td>{l.variance ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
