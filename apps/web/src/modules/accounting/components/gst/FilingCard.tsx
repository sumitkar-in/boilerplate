import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Card, useToast } from "@boilerplate/ui-common";
import { recordGstFiling, type GstOverview } from "../../api/gstOverview";

const RETURNS = ["gstr1", "gstr3b"] as const;
type Props = { overview: GstOverview; canEdit: boolean; onDone: () => void };

export function FilingCard({ overview, canEdit, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [filedOn, setFiledOn] = useState("");
  const [reference, setReference] = useState("");

  async function record(returnType: (typeof RETURNS)[number]) {
    try {
      await recordGstFiling({
        period: overview.period,
        returnType,
        filedOn,
        reference: reference.trim() || undefined,
      });
      onDone();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.drafts.failed"),
        "error",
      );
    }
  }

  return (
    <Card title={t("accounting.gstOverview.returns")}>
      <ul className="mb-3 text-sm">
        {RETURNS.map((type) => {
          const filed = overview.filings.find((f) => f.returnType === type);
          return (
            <li key={type}>
              {t(`accounting.gstOverview.types.${type}`)}:{" "}
              {filed
                ? `${t("accounting.gstOverview.filed")} ${filed.filedOn} ${filed.reference ?? ""}`
                : t("accounting.gstOverview.notFiled")}
            </li>
          );
        })}
      </ul>
      {canEdit && (
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label>
            {t("accounting.gstOverview.filedOn")}
            <input
              type="date"
              className="ui-input"
              value={filedOn}
              onChange={(e) => setFiledOn(e.target.value)}
            />
          </label>
          <label>
            {t("accounting.gstOverview.reference")}
            <input
              className="ui-input"
              maxLength={64}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </label>
          {RETURNS.map((type) => (
            <Button
              key={type}
              size="sm"
              variant="outline"
              disabled={!filedOn}
              onClick={() => void record(type)}
            >
              {t("accounting.gstOverview.record")}{" "}
              {t(`accounting.gstOverview.types.${type}`)}
            </Button>
          ))}
        </div>
      )}
    </Card>
  );
}
