import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Trash2 } from "lucide-react";
import { Button, Card, useAsyncData, useToast } from "@boilerplate/ui-common";
import {
  addCostTemplate,
  listCostTemplates,
  removeCostTemplate,
} from "../../api/budgets";
import { listAllCostCentres } from "../../api/costCentres";

const WHOLE = 10_000;
const BLANK = { costCentreId: "", percent: "" };

/** Named percentage splits over cost centres. */
export function CostTemplatesCard({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [shares, setShares] = useState([BLANK, BLANK]);
  const load = useCallback(
    async () => ({
      templates: await listCostTemplates(),
      centres: await listAllCostCentres(),
    }),
    [],
  );
  const { data, reload } = useAsyncData(load, t("accounting.loadFailed"));
  const bp = shares.map((s) => Math.round(Number(s.percent) * 100));
  const ready =
    name.trim() !== "" &&
    shares.every((s) => s.costCentreId) &&
    bp.reduce((a, b) => a + b, 0) === WHOLE;
  const centre = (id: string) => data?.centres.find((c) => c.id === id)?.name;

  async function run(work: () => Promise<unknown>) {
    try {
      await work();
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.drafts.failed"),
        "error",
      );
    }
  }
  return (
    <Card title={t("accounting.splits.title")}>
      <ul className="flex flex-col gap-1 text-sm">
        {data?.templates.map((tpl) => (
          <li key={tpl.id} className="flex items-center gap-2">
            {tpl.name}:{" "}
            {tpl.shares
              .map((s) => `${centre(s.costCentreId)} ${s.bp / 100}%`)
              .join(", ")}
            {canEdit && (
              <Button
                size="sm"
                variant="ghost"
                aria-label={t("accounting.splits.remove")}
                onClick={() => void run(() => removeCostTemplate(tpl.id))}
              >
                <Trash2 size={14} aria-hidden="true" />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <div className="flex flex-col gap-2 text-sm">
          <input
            className="ui-input"
            value={name}
            maxLength={120}
            aria-label={t("accounting.recurring.name")}
            placeholder={t("accounting.recurring.name")}
            onChange={(e) => setName(e.target.value)}
          />
          {shares.map((share, i) => {
            const set = (patch: Partial<typeof BLANK>) =>
              setShares(
                shares.map((s, j) => (i === j ? { ...s, ...patch } : s)),
              );
            return (
              <div key={i} className="flex gap-2">
                <select
                  className="ui-input"
                  value={share.costCentreId}
                  aria-label={t("accounting.splits.centre")}
                  onChange={(e) => set({ costCentreId: e.target.value })}
                >
                  <option value="">{t("accounting.splits.centre")}</option>
                  {data?.centres.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  className="ui-input"
                  inputMode="decimal"
                  aria-label={t("accounting.splits.percent")}
                  placeholder={t("accounting.splits.percent")}
                  value={share.percent}
                  onChange={(e) => set({ percent: e.target.value })}
                />
              </div>
            );
          })}
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShares([...shares, BLANK])}
            >
              {t("accounting.documents.addItem")}
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={!ready}
              onClick={() =>
                void run(async () => {
                  await addCostTemplate({
                    name: name.trim(),
                    shares: shares.map((s, i) => ({
                      costCentreId: s.costCentreId,
                      bp: bp[i],
                    })),
                  });
                  setName("");
                  setShares([BLANK, BLANK]);
                })
              }
            >
              {t("accounting.entries.save")}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
