import { useTranslation } from "react-i18next";
import { Card, StatusPill } from "@boilerplate/ui-common";
import type { LockedRange } from "../api";
import { PeriodRangeForm } from "./PeriodRangeForm";
import { PeriodRangeList } from "./PeriodRangeList";

type Props = {
  ranges: LockedRange[];
  canConfigure: boolean;
  onChanged: () => void;
};

/** Lock a period from one date to another, and reopen it later with a reason. */
export function PeriodRangesCard({ ranges, canConfigure, onChanged }: Props) {
  const { t } = useTranslation();
  const active = ranges.filter((r) => !r.unlockedAt).length;
  return (
    <Card
      title={t("accounting.periods.rangesTitle")}
      actions={
        <StatusPill
          label={String(active)}
          tone={active ? "warning" : "success"}
          dot={false}
        />
      }
    >
      <div className="flex flex-col gap-4">
        {canConfigure && <PeriodRangeForm onChanged={onChanged} />}
        <PeriodRangeList
          ranges={ranges}
          canConfigure={canConfigure}
          onChanged={onChanged}
        />
      </div>
    </Card>
  );
}
