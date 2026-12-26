import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Checkbox,
  Input,
  Textarea,
  useAsyncData,
} from "@boilerplate/ui-common";
import {
  addCompetency,
  getSetup,
  saveScale,
  setCompetency,
} from "../api/reviews";
import { useAct } from "./useAct";

/** The competencies rated and the scale they are rated on. Cycles already open keep their own copy. */
export function RatingSetup() {
  const { t } = useTranslation();
  const act = useAct();
  const { data, reload } = useAsyncData(getSetup, t("performance.failed"));
  const [name, setName] = useState("");
  const [scale, setScale] = useState<string | null>(null);
  const run = async (work: () => Promise<unknown>) => {
    if (await act(work)) await reload();
  };
  const shown = scale ?? (data?.levels ?? []).map((l) => l.label).join("\n");
  const levels = shown
    .split("\n")
    .map((label) => label.trim())
    .filter(Boolean)
    .map((label, i) => ({ score: i + 1, label }));
  return (
    <section
      className="ui-page-body"
      aria-label={t("performance.cycles.setup")}
    >
      <h3>{t("performance.cycles.competencies")}</h3>
      {data?.competencies.map((c) => (
        <Checkbox
          key={c.id}
          label={c.name}
          checked={c.active}
          onChange={(e) =>
            void run(() => setCompetency(c.id, e.target.checked))
          }
        />
      ))}
      <Input
        aria-label={t("performance.cycles.newCompetency")}
        placeholder={t("performance.cycles.newCompetency")}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Button
        variant="ghost"
        disabled={!name.trim()}
        onClick={() =>
          void run(() => addCompetency(name.trim())).then(() => setName(""))
        }
      >
        {t("performance.cycles.addCompetency")}
      </Button>
      <Textarea
        label={t("performance.cycles.scale")}
        value={shown}
        onChange={(e) => setScale(e.target.value)}
      />
      <Button
        variant="ghost"
        disabled={levels.length < 2}
        onClick={() => void run(() => saveScale(levels))}
      >
        {t("performance.save")}
      </Button>
    </section>
  );
}
