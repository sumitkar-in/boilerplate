import type { TFunction } from "i18next";
import {
  PLACEMENT_KEYS,
  type PlacementKey,
  type PlacementOptions,
} from "./usePlacementOptions";

/** "Department: Sales → Operations", with ids turned into names where the list has them. */
export function describeChanges(
  changes: Record<string, unknown>,
  options: PlacementOptions | null,
  t: TFunction,
): string {
  const name = (key: string, value: unknown) => {
    if (value === null || value === undefined) return t("people.masters.none");
    if (!(PLACEMENT_KEYS as readonly string[]).includes(key))
      return String(value);
    const found = options?.[key as PlacementKey].find((o) => o.id === value);
    return found?.name ?? "…";
  };
  return Object.entries(changes)
    .filter(([key]) => key !== "designation")
    .map(([key, value]) => {
      const pair = value as { from?: unknown; to?: unknown };
      const shown =
        typeof value === "object" && value !== null
          ? `${name(key, pair.from)} → ${name(key, pair.to)}`
          : name(key, value);
      return `${t(`people.job.fields.${key}`)}: ${shown}`;
    })
    .join("; ");
}
