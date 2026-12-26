import { useTranslation } from "react-i18next";
import { Button } from "@boilerplate/ui-common";
import { enrolCycle, releaseCycle, type Cycle } from "../api/reviews";
import { useAct } from "./useAct";

export function CycleActions({
  cycle,
  onOpen,
  onChanged,
}: {
  cycle: Cycle;
  onOpen: (id: string) => void;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const act = useAct();
  const run = async (work: (id: string) => Promise<unknown>) => {
    if (await act(() => work(cycle.id))) onChanged();
  };
  return (
    <span className="flex gap-2">
      <Button size="sm" variant="ghost" onClick={() => onOpen(cycle.id)}>
        {t("performance.cycles.reviews")}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => void run(enrolCycle)}>
        {t("performance.cycles.enrol")}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={!cycle.counts.approved}
        onClick={() => void run(releaseCycle)}
      >
        {t("performance.cycles.release")}
      </Button>
    </span>
  );
}
