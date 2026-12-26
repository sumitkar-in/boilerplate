import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AsyncBoundary,
  Button,
  Modal,
  MoneyDisplay,
  MoneyInput,
  Select,
  useAsyncData,
} from "@boilerplate/ui-common";
import { apiListMembers } from "../../../../core/api-client";
import { getPeriods } from "../../api";
import { boxCounts, updateBox, type PettyCashBox } from "../../api/pettyCash";
import { useRun } from "../tds/useRun";

type Props = {
  box: PettyCashBox;
  canEdit: boolean;
  onClose: () => void;
  onDone: () => void;
};

/** A box's float and what has been counted in it. */
export function BoxHistory({ box, canEdit, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const run = useRun();
  const [float, setFloat] = useState(box.floatMinor);
  const load = useCallback(
    async () => ({
      counts: await boxCounts(box.id),
      currency: (await getPeriods()).baseCurrency,
      // Only administrators may list members; others simply get no chooser.
      members: canEdit
        ? await apiListMembers({ limit: 200 })
            .then((r) => r.rows)
            .catch(() => [])
        : [],
    }),
    [box.id, canEdit],
  );
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );
  const money = (minor: string) => (
    <MoneyDisplay minorUnits={minor} currency={data!.currency!} />
  );

  async function change(body: Parameters<typeof updateBox>[1]) {
    if (await run(() => updateBox(box.id, body))) {
      onDone();
      onClose();
    }
  }

  return (
    <Modal isOpen onClose={onClose} title={box.name}>
      <AsyncBoundary
        loading={loading}
        error={error}
        onRetry={() => void reload()}
        errorTitle={t("accounting.loadFailed")}
        retryLabel={t("accounting.documents.retry")}
      >
        {data?.currency && (
          <div className="flex flex-col gap-3 text-sm">
            {canEdit && (
              <div className="flex flex-wrap items-end gap-2">
                <MoneyInput
                  label={t("accounting.petty.amount.create")}
                  currency={data.currency}
                  value={float}
                  onChange={setFloat}
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!float || float === box.floatMinor}
                  onClick={() => void change({ floatMinor: float })}
                >
                  {t("accounting.entries.save")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void change({ isActive: !box.isActive })}
                >
                  {t(`accounting.petty.${box.isActive ? "close" : "reopen"}`)}
                </Button>
              </div>
            )}
            {data.members.length > 0 && (
              <Select
                label={t("accounting.petty.custodian")}
                value={box.custodianUserId ?? ""}
                options={data.members.map((m) => ({
                  value: m.userId,
                  label: m.email,
                }))}
                onChange={(e) =>
                  void change({ custodianUserId: e.target.value })
                }
              />
            )}
            {data.counts.length === 0 && (
              <p>{t("accounting.petty.noCounts")}</p>
            )}
            <ul>
              {data.counts.map((c) => (
                <li key={c.id}>
                  {c.countDate}: {t("accounting.petty.counted")}{" "}
                  {money(c.countedMinor)} · {t("accounting.petty.book")}{" "}
                  {money(c.bookMinor)} {c.note}
                </li>
              ))}
            </ul>
          </div>
        )}
      </AsyncBoundary>
    </Modal>
  );
}
