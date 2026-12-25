import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  MoneyDisplay,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { getSummary, getSummaryWords } from "../../api/ai";

const today = () => new Date().toLocaleDateString("en-CA");

/** The last weeks of sales against the ones before, and, with AI on, the same in sentences. */
export function SalesSummary() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const load = useCallback(() => getSummary(today()), []);
  const { data } = useAsyncData(load, t("retail.failed"));
  const [words, setWords] = useState<string>();
  const [busy, setBusy] = useState(false);
  const explain = async () => {
    setBusy(true);
    try {
      const { text } = await getSummaryWords(today());
      setWords(text ?? t("retail.insights.noWords"));
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("retail.failed"), "error");
    } finally {
      setBusy(false);
    }
  };
  if (!data) return null;
  const money = (minorUnits: string) => (
    <MoneyDisplay minorUnits={minorUnits} currency={data.currency} />
  );

  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold">
        {t("retail.insights.summaryTitle", { days: data.days })}
      </h2>
      <p>
        {money(data.current.netMinor)} · {data.current.bills}{" "}
        {t("retail.insights.bills")} · {t("retail.insights.before")}{" "}
        {money(data.previous.netMinor)}
      </p>
      <ul className="text-sm">
        {data.top.map((p) => (
          <li key={p.name}>
            {p.name} · {money(p.netMinor)}
          </li>
        ))}
      </ul>
      {data.aiEnabled && (
        <div>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void explain()}
          >
            {t("retail.insights.explain")}
          </Button>
        </div>
      )}
      {words && <p className="text-sm">{words}</p>}
    </section>
  );
}
