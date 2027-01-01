import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  useAccess,
  useAsyncData,
  useServerTable,
} from "@boilerplate/ui-common";
import {
  colleagues,
  listRotations,
  listShifts,
  roster,
  shortages,
} from "../api/attendance";
import { MonthPicker } from "../components/MonthPicker";
import { RosterForm, type RosterFormKind } from "../components/RosterForm";
import { RosterPager } from "../components/RosterPager";
import { ShortageAlertSettings } from "../components/ShortageAlertSettings";
import { RosterGrid } from "../components/RosterGrid";
import { weekDates } from "../week";

const FORMS: RosterFormKind[] = ["set", "rotation", "generate"];

export function RosterPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const [offset, setOffset] = useState(0);
  const [form, setForm] = useState<RosterFormKind | null>(null);
  const dates = weekDates(offset);
  const [from, to] = [dates[0], dates[6]];
  const failed = t("attendance.failed");
  const table = useServerTable();
  const plan = useAsyncData(
    useCallback(() => roster(from, to, table.query), [from, to, table.query]),
    failed,
  );
  const short = useAsyncData(
    useCallback(() => shortages(from, to), [from, to]),
    failed,
  );
  const shifts = useAsyncData(listShifts, failed);
  const rotations = useAsyncData(listRotations, failed);
  const people = useAsyncData(colleagues, failed);
  const reload = () =>
    void Promise.all([plan.reload(), short.reload(), rotations.reload()]);

  return (
    <>
      {canConfigure && (
        <div className="mb-3 flex max-md:flex-wrap gap-2">
          {FORMS.map((kind) => (
            <Button key={kind} size="sm" onClick={() => setForm(kind)}>
              {t(`attendance.rosterForms.${kind}`)}
            </Button>
          ))}
          <ShortageAlertSettings />
        </div>
      )}
      <MonthPicker
        label={`${from} – ${to}`}
        onStep={(by) => setOffset((n) => n + by)}
      />
      <RosterGrid
        dates={dates}
        rows={plan.data?.rows ?? []}
        shifts={shifts.data ?? []}
      />
      <RosterPager table={table} total={plan.data?.total ?? 0} />
      {!!short.data?.length && (
        <>
          <h3>{t("attendance.shortages")}</h3>
          <ul>
            {short.data.map((s) => (
              <li key={`${s.date}:${s.shift}`}>
                {s.date} · {s.shift} · {s.planned}/{s.needed}
              </li>
            ))}
          </ul>
        </>
      )}
      {form && (
        <RosterForm
          kind={form}
          people={people.data ?? []}
          shifts={shifts.data ?? []}
          rotations={rotations.data ?? []}
          onClose={() => setForm(null)}
          onDone={reload}
        />
      )}
    </>
  );
}
