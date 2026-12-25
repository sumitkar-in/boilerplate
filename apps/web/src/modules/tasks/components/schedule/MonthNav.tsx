import { Button } from "@boilerplate/ui-common";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";

export function MonthNav({
  label,
  onMove,
}: {
  label: string;
  onMove: (step: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        aria-label={t("tasks.schedule.earlier")}
        onClick={() => onMove(-1)}
      >
        <ChevronLeft size={14} aria-hidden="true" />
      </Button>
      <strong>{label}</strong>
      <Button
        variant="outline"
        size="sm"
        aria-label={t("tasks.schedule.later")}
        onClick={() => onMove(1)}
      >
        <ChevronRight size={14} aria-hidden="true" />
      </Button>
    </div>
  );
}
