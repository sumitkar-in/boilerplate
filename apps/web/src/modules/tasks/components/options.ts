import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  TASK_TYPES,
} from "@boilerplate/contracts";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

export function useTaskOptions() {
  const { t } = useTranslation();
  return useMemo(() => {
    const make = (group: string, keys: readonly string[]) =>
      keys.map((value) => ({ value, label: t(`tasks.${group}.${value}`) }));
    return {
      statuses: make("status", TASK_STATUSES),
      priorities: make("priority", TASK_PRIORITIES),
      types: make("type", TASK_TYPES),
    };
  }, [t]);
}
