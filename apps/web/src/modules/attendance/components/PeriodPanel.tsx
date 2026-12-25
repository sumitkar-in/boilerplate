import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  Button,
  useAccess,
  useAsyncData,
} from "@boilerplate/ui-common";
import { lockedMonths, reopenMonth, type PeriodEvent } from "../api/attendance";
import { eventColumns } from "../auditColumns";
import { FormModal } from "./FormModal";

/** The locked months with their reopening, then every lock and reopening so far. */
export function PeriodPanel({
  events,
  onReopened,
}: {
  events: PeriodEvent[];
  onReopened: () => void;
}) {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const [month, setMonth] = useState<string | null>(null);
  const load = useCallback(() => lockedMonths(), []);
  const { data, reload } = useAsyncData(load, t("attendance.failed"));
  const columns = useMemo(() => eventColumns(t), [t]);
  return (
    <>
      <h3>{t("attendance.audit.locked")}</h3>
      {data?.length === 0 && <p>{t("attendance.audit.noneLocked")}</p>}
      <ul className="mb-3">
        {(data ?? []).map((p) => (
          <li key={p.month} className="flex items-center gap-2">
            <span>{p.month}</span>
            {canConfigure && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setMonth(p.month)}
              >
                {t("attendance.audit.reopen")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      <h3>{t("attendance.audit.history")}</h3>
      <AdvancedDataTable<PeriodEvent>
        data={events}
        columns={columns}
        rowKey={(r) => r.id}
        emptyMessage={t("attendance.audit.noHistory")}
      />
      {month && (
        <FormModal
          title={t("attendance.audit.reopenMonth", { month })}
          fields={[
            {
              key: "reason",
              label: t("attendance.audit.reason"),
              required: true,
            },
          ]}
          onSubmit={(v) => reopenMonth(month, String(v.reason))}
          onClose={() => setMonth(null)}
          onDone={() => {
            void reload();
            onReopened();
          }}
        />
      )}
    </>
  );
}
