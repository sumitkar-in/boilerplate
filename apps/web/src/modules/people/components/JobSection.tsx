import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  SchemaFormModal,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  addJobChange,
  addSuspension,
  cancelJobChange,
  endSuspension,
  getJobChanges,
  getSuspensions,
} from "../api/lifecycle";
import { JobList } from "./JobList";
import { jobFields, type JobForm } from "./jobFields";
import type { PlacementOptions } from "./usePlacementOptions";

type Props = {
  employeeId: string;
  options: PlacementOptions | null;
  onChanged: () => void;
};

/** Transfers, promotions and suspensions. Hidden when the caller may not read them. */
export function JobSection({ employeeId, options, onChanged }: Props) {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const [form, setForm] = useState<{ name: JobForm; id?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const load = useCallback(
    () =>
      Promise.all([
        getJobChanges(employeeId),
        getSuspensions(employeeId),
      ]).catch(() => null),
    [employeeId],
  );
  const { data, reload } = useAsyncData(load, t("people.loadFailed"));
  if (!data) return null;
  const [changes, suspensions] = data;

  async function run(work: () => Promise<unknown>) {
    setSaving(true);
    try {
      await work();
      setForm(null);
      await reload();
      onChanged();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("people.loadFailed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  const submit = (values: Record<string, unknown>) =>
    run(() => {
      if (form?.name === "change") return addJobChange(employeeId, values);
      if (form?.name === "suspension") return addSuspension(employeeId, values);
      return endSuspension(employeeId, form!.id!, String(values.toDate));
    });

  return (
    <div className="mb-4">
      <h3>{t("people.job.title")}</h3>
      {canConfigure && (
        <div className="mb-2 flex gap-2">
          <Button size="sm" onClick={() => setForm({ name: "change" })}>
            {t("people.job.addChange")}
          </Button>
          <Button size="sm" onClick={() => setForm({ name: "suspension" })}>
            {t("people.job.suspend")}
          </Button>
        </div>
      )}
      <JobList
        changes={changes}
        suspensions={suspensions}
        options={options}
        onCancel={(id) => void run(() => cancelJobChange(employeeId, id))}
        onEnd={(id) => setForm({ name: "end", id })}
      />
      {form && (
        <SchemaFormModal
          isOpen
          columns={2}
          title={t(`people.job.forms.${form.name}`)}
          cancelLabel={t("people.cancel")}
          saveLabel={t("people.save")}
          isSubmitting={saving}
          initial={null}
          fields={jobFields(form.name, options, t)}
          onClose={() => setForm(null)}
          onSubmit={(values) => void submit(values)}
        />
      )}
    </div>
  );
}
