import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  addBackground,
  getBackground,
  getNotes,
  removeBackground,
  type BackgroundKind,
} from "../api/background";
import { backgroundFields } from "./backgroundFields";
import { BackgroundList } from "./BackgroundList";

/** Education, earlier jobs and HR notes. Each part is hidden when the caller may not read it. */
export function BackgroundSection({ employeeId }: { employeeId: string }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [form, setForm] = useState<BackgroundKind | null>(null);
  const [saving, setSaving] = useState(false);
  const load = useCallback(
    () =>
      Promise.all([
        getBackground(employeeId).catch(() => null),
        getNotes(employeeId).catch(() => null),
      ]).then(([background, notes]) => ({ background, notes })),
    [employeeId],
  );
  const { data, reload } = useAsyncData(load, t("people.loadFailed"));
  if (!data) return null;

  async function run(work: () => Promise<unknown>) {
    setSaving(true);
    try {
      await work();
      setForm(null);
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("people.loadFailed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  const list = (kind: BackgroundKind, rows: { id: string; text: string }[]) => (
    <BackgroundList
      title={t(`people.background.titles.${kind}`)}
      rows={rows}
      onAdd={() => setForm(kind)}
      onRemove={(id) => void run(() => removeBackground(employeeId, kind, id))}
    />
  );
  const join = (...parts: unknown[]) => parts.filter(Boolean).join(" · ");

  return (
    <>
      {data.background &&
        list(
          "qualifications",
          data.background.qualifications.map((q) => ({
            id: q.id,
            text: join(
              q.qualification,
              q.institution,
              q.completedYear,
              q.grade,
            ),
          })),
        )}
      {data.background &&
        list(
          "experience",
          data.background.experience.map((x) => ({
            id: x.id,
            text: join(
              x.title,
              x.employer,
              `${x.fromDate} → ${x.toDate ?? ""}`,
              x.summary,
            ),
          })),
        )}
      {data.notes &&
        list(
          "notes",
          data.notes.map((n) => ({
            id: n.id,
            text: join(n.createdAt.slice(0, 10), n.note),
          })),
        )}
      {form && (
        <SchemaFormModal
          isOpen
          title={t(`people.background.titles.${form}`)}
          cancelLabel={t("people.cancel")}
          saveLabel={t("people.save")}
          isSubmitting={saving}
          initial={null}
          fields={backgroundFields(form, t)}
          onClose={() => setForm(null)}
          onSubmit={(values) =>
            void run(() => addBackground(employeeId, form, values))
          }
        />
      )}
    </>
  );
}
