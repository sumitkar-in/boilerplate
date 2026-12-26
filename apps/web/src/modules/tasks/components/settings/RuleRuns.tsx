import { useTranslation } from "react-i18next";
import type { TaskRuleRun } from "../../api";

export function RuleRuns({ rows }: { rows: TaskRuleRun[] }) {
  const { t } = useTranslation();
  if (!rows.length) return <p>{t("tasks.rules.noRuns")}</p>;
  return (
    <ul>
      {rows.map((row) => (
        <li key={row.id}>
          {new Date(row.createdAt).toLocaleString()} · {row.taskKey} ·{" "}
          {t(`tasks.rules.outcomes.${row.outcome}`)}
          {row.detail && ` (${row.detail})`}
        </li>
      ))}
    </ul>
  );
}
