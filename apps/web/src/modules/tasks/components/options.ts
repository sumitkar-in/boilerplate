import {
  TASK_PRIORITIES,
  TASK_TYPES,
} from "@boilerplate/contracts";
import { useContext, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { StatusesContext } from "../hooks/useStatuses";

export function useTaskOptions() {
  const { t } = useTranslation();
  const statuses = useContext(StatusesContext);
  return useMemo(() => {
    const make = (group: string, keys: readonly string[]) =>
      keys.map((value) => ({ value, label: t(`tasks.${group}.${value}`) }));
    return {
      statuses: statuses.map((s) => ({ value: s.key, label: s.name })),
      priorities: make("priority", TASK_PRIORITIES),
      types: make("type", TASK_TYPES),
    };
  }, [t, statuses]);
}
