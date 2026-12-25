import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import {
  Button,
  EmptyState,
  Switch,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { listSchedules, setScheduleActive } from "../api";
import { ScheduleModal } from "../components/ScheduleModal";

/** Invoices raised on a schedule. A failed run shows why here and is tried again. */
export function RecurringPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canConfigure } = useAccess();
  const { data, reload } = useAsyncData(listSchedules, t("sales.failed"));
  const [adding, setAdding] = useState(false);
  const toggle = (id: string, on: boolean) =>
    setScheduleActive(id, on)
      .then(reload)
      .catch(() => showToast(t("sales.failed"), "error"));
  return (
    <section className="flex flex-col gap-3">
      {canConfigure && (
        <Button
          variant="primary"
          size="sm"
          className="self-end"
          onClick={() => setAdding(true)}
        >
          <Plus size={14} aria-hidden="true" />
          {t("sales.newSchedule")}
        </Button>
      )}
      {(data ?? []).length === 0 && <EmptyState title={t("sales.none")} />}
      {(data ?? []).map((s) => (
        <div
          key={s.id}
          className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3"
        >
          <div>
            <div className="font-medium">{s.name}</div>
            <div className="text-xs text-[var(--text-muted)]">
              {t(`sales.frequency.${s.frequency}`)} ·{" "}
              {t("sales.next", { date: s.nextDate, runs: s.runs })}
            </div>
            {s.lastError && (
              <div className="text-xs text-[var(--danger)]">{s.lastError}</div>
            )}
          </div>
          <Switch
            checked={s.isActive}
            disabled={!canConfigure}
            ariaLabel={s.name}
            onChange={(on) => void toggle(s.id, on)}
          />
        </div>
      ))}
      {adding && (
        <ScheduleModal
          onClose={() => setAdding(false)}
          onSaved={() => void reload()}
        />
      )}
    </section>
  );
}
