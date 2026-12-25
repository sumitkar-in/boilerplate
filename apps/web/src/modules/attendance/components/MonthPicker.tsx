import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@boilerplate/ui-common";

type Props = { label: string; onStep: (by: number) => void };

export function MonthPicker({ label, onStep }: Props) {
  const { t } = useTranslation();
  return (
    <div className="mb-3 flex items-center gap-2">
      <Button
        size="sm"
        variant="ghost"
        aria-label={t("attendance.previousMonth")}
        onClick={() => onStep(-1)}
      >
        <ChevronLeft size={16} aria-hidden="true" />
      </Button>
      <h3>{label}</h3>
      <Button
        size="sm"
        variant="ghost"
        aria-label={t("attendance.nextMonth")}
        onClick={() => onStep(1)}
      >
        <ChevronRight size={16} aria-hidden="true" />
      </Button>
    </div>
  );
}
