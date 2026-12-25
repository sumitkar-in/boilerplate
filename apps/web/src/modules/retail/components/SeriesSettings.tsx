import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Switch,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { addSeries, listSeries, setSeriesActive } from "../api/billing";

/** Extra bill numbering series, such as one for online sales. */
export function SeriesSettings() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { data, reload } = useAsyncData(listSeries, t("retail.failed"));
  const [name, setName] = useState("");
  const [prefix, setPrefix] = useState("");
  const run = (job: Promise<unknown>) =>
    job
      .then(reload)
      .catch((e: unknown) =>
        showToast(e instanceof Error ? e.message : t("retail.failed"), "error"),
      );
  const add = () =>
    run(
      addSeries({ code: prefix, name: name.trim(), prefix }).then(() => {
        setName("");
        setPrefix("");
      }),
    );
  return (
    <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
      <h2 className="mb-3 text-base font-semibold">
        {t("retail.billing.series")}
      </h2>
      {(data ?? []).map((s) => (
        <div key={s.id} className="flex items-center justify-between py-1">
          <span>
            {s.name} ({s.prefix})
          </span>
          <Switch
            checked={s.isActive}
            ariaLabel={s.name}
            onChange={(v) => void run(setSeriesActive(s.id, v))}
          />
        </div>
      ))}
      <div className="grid grid-cols-[1fr_10rem_auto] items-end gap-2">
        <Input
          label={t("retail.billing.name")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Input
          label={t("retail.billing.prefix")}
          value={prefix}
          maxLength={8}
          onChange={(e) => setPrefix(e.target.value)}
        />
        <Button
          variant="outline"
          disabled={!name.trim() || !prefix}
          onClick={() => void add()}
        >
          {t("retail.billing.add")}
        </Button>
      </div>
    </section>
  );
}
