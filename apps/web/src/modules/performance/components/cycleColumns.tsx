import type { TFunction } from "i18next";
import { REVIEW_STATUSES } from "@boilerplate/contracts";
import type { AdvancedTableColumn } from "@boilerplate/ui-common";
import type { Cycle } from "../api/reviews";
import { CycleActions } from "./CycleActions";

export function cycleColumns(
  t: TFunction,
  onOpen: (id: string) => void,
  onChanged: () => void,
): AdvancedTableColumn<Cycle>[] {
  const col = (key: string, value: (c: Cycle) => string) => ({
    key,
    title: t(`performance.cycles.${key}`),
    getValue: value,
    filterable: false,
    sortable: false,
  });
  return [
    col("name", (c) => c.name),
    col("period", (c) => `${c.periodFrom} - ${c.periodTo}`),
    col("progress", (c) =>
      REVIEW_STATUSES.filter((s) => c.counts[s])
        .map((s) => `${t(`performance.reviews.statuses.${s}`)}: ${c.counts[s]}`)
        .join(", "),
    ),
    {
      ...col("actions", () => ""),
      title: "",
      render: (c: Cycle) => (
        <CycleActions cycle={c} onOpen={onOpen} onChanged={onChanged} />
      ),
    },
  ];
}
