import { useTranslation } from "react-i18next";
import { Select, StatCard } from "@boilerplate/ui-common";
import {
  VISITOR_STATUSES,
  type VisitorStatus,
  type VisitorSummary,
} from "@boilerplate/contracts";

type Props = {
  summary: VisitorSummary | null;
  status: VisitorStatus | "";
  onStatusChange: (status: VisitorStatus | "") => void;
};

const COUNTS = ["expected", "inside", "checkedOut"] as const;

export function VisitorToolbar({ summary, status, onStatusChange }: Props) {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-3 items-end">
      {COUNTS.map((key) => (
        <StatCard
          key={key}
          label={t(`visitors.summary.${key}`)}
          value={summary?.[key] ?? "-"}
        />
      ))}
      <Select
        label={t("visitors.statusFilter")}
        value={status}
        onChange={(e) =>
          onStatusChange(e.target.value as VisitorStatus | "")
        }
        options={[
          { value: "", label: t("visitors.allStatuses") },
          ...VISITOR_STATUSES.map((value) => ({
            value,
            label: t(`visitors.status.${value}`),
          })),
        ]}
      />
    </div>
  );
}
