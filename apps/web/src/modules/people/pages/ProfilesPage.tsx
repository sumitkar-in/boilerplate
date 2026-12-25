import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button, Input, useAccess } from "@boilerplate/ui-common";
import {
  HR_EMPLOYEE_TYPES,
  HR_EMPLOYMENT_STATUSES,
  HR_WORK_TIMES,
} from "@boilerplate/contracts";
import { listProfiles, type HrFilters, type HrProfile } from "../api/people";
import { ListPage } from "../components/ListPage";
import { ProfileCsvActions } from "../components/ProfileCsvActions";
import { ProfileFormModal } from "../components/ProfileFormModal";

const select = (
  label: string,
  value: string,
  onChange: (v: string) => void,
  options: Array<[string, string]>,
) => (
  <label className="flex flex-col text-sm">
    {label}
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map(([v, text]) => (
        <option key={v} value={v}>
          {text}
        </option>
      ))}
    </select>
  </label>
);

export function ProfilesPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const navigate = useNavigate();
  const [filters, setFilters] = useState<HrFilters>({});
  const [form, setForm] = useState<(() => Promise<unknown>) | null>(null);
  const load = useCallback(
    (q: Parameters<typeof listProfiles>[0]) => listProfiles(q, filters),
    [filters],
  );
  const set = (patch: HrFilters) => setFilters((f) => ({ ...f, ...patch }));
  const columns = useMemo(() => {
    const text = (key: string, title: string, v: (r: HrProfile) => string) => ({
      key,
      title,
      filterable: false,
      sortable: false,
      getValue: v,
    });
    return [
      text("code", t("people.profiles.code"), (r) => r.employeeCode),
      text("name", t("people.profiles.employee"), (r) => r.name),
      text("type", t("people.profiles.type"), (r) =>
        t(`people.types.${r.type}`),
      ),
      text(
        "designation",
        t("people.profiles.designation"),
        (r) => r.designation ?? "",
      ),
      text("joined", t("people.profiles.joiningDate"), (r) => r.joiningDate),
      text("workTime", t("people.profiles.workTime"), (r) =>
        t(`people.workTimes.${r.workTime}`),
      ),
      text("status", t("people.profiles.status"), (r) =>
        t(`people.statuses.${r.status}`),
      ),
    ];
  }, [t]);
  return (
    <>
      <div className="mb-3 flex items-end gap-3">
        {select(
          t("people.profiles.type"),
          filters.type ?? "",
          (v) => set({ type: v }),
          [
            ["", t("people.all")],
            ...HR_EMPLOYEE_TYPES.map((x): [string, string] => [
              x,
              t(`people.types.${x}`),
            ]),
          ],
        )}
        {select(
          t("people.profiles.status"),
          filters.status ?? "",
          (v) => set({ status: v }),
          [
            ["", t("people.all")],
            ["active", t("people.statuses.active")],
            ...HR_EMPLOYMENT_STATUSES.map((x): [string, string] => [
              x,
              t(`people.statuses.${x}`),
            ]),
          ],
        )}
        {select(
          t("people.profiles.workTime"),
          filters.workTime ?? "",
          (v) => set({ workTime: v }),
          [
            ["", t("people.all")],
            ...HR_WORK_TIMES.map((x): [string, string] => [
              x,
              t(`people.workTimes.${x}`),
            ]),
          ],
        )}
        <Input
          label={t("people.profiles.joinedFrom")}
          placeholder="YYYY-MM-DD"
          value={filters.joinedFrom ?? ""}
          onChange={(e) => set({ joinedFrom: e.target.value })}
        />
        <Input
          label={t("people.profiles.joinedTo")}
          placeholder="YYYY-MM-DD"
          value={filters.joinedTo ?? ""}
          onChange={(e) => set({ joinedTo: e.target.value })}
        />
      </div>
      <ListPage<HrProfile>
        key={JSON.stringify(filters)}
        i18n="people.profiles"
        load={load}
        columns={columns}
        rowKey={(r) => r.id}
        toolbar={(reload) => (
          <div className="flex gap-2">
            <ProfileCsvActions
              filters={filters}
              onImported={() => void reload()}
            />
            {canConfigure && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setForm(() => reload)}
              >
                <Plus size={14} aria-hidden="true" />
                {t("people.profiles.new")}
              </Button>
            )}
          </div>
        )}
        actions={(row) => (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => navigate(`/people/profiles/${row.employeeId}`)}
          >
            {t("people.open")}
          </Button>
        )}
      />
      {form && (
        <ProfileFormModal
          onClose={() => setForm(null)}
          onDone={() => void form()}
        />
      )}
    </>
  );
}
