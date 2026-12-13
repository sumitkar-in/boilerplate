import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  EntityTimelineDrawer,
  useToast,
  type TimelineEntry,
} from "@boilerplate/ui-common";
import { ActivityForm } from "./ActivityForm";
import {
  activitiesApi,
  notesApi,
  type Activity,
  type EntityType,
  type Note,
} from "../api";

type Props = {
  entityType: EntityType;
  entityId: string | null;
  onClose: () => void;
};

const forEntity = (entityId: string) => ({
  filters: JSON.stringify([
    { field: "entityId", operator: "equals", value: entityId },
  ]),
  sortBy: "createdAt",
  sortDir: "desc" as const,
  limit: 100,
});

/** Notes and activities for one CRM record, newest first, with a quick-add note form. */
export function EntityActivityDrawer({ entityType, entityId, onClose }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [notes, setNotes] = useState<Note[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [body, setBody] = useState("");

  const load = useCallback(async () => {
    if (!entityId) return;
    try {
      const [n, a] = await Promise.all([
        notesApi.list(forEntity(entityId)),
        activitiesApi.list(forEntity(entityId)),
      ]);
      setNotes(n.rows);
      setActivities(a.rows);
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("crm.loadFailed"), "error");
    }
  }, [entityId, showToast, t]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const entries: TimelineEntry[] = [
    ...notes.map((n) => ({
      id: `n-${n.id}`,
      title: t("crm.note"),
      description: n.body,
      timestamp: n.createdAt,
    })),
    ...activities.map((a) => ({
      id: `a-${a.id}`,
      title: `${t(`crm.activityType.${a.type}`)}: ${a.subject}`,
      timestamp: a.dueAt ?? a.createdAt,
    })),
  ].sort((x, y) => y.timestamp.localeCompare(x.timestamp));

  async function addActivity(input: { type: string; subject: string }) {
    if (!entityId) return;
    try {
      await activitiesApi.create({ ...input, entityType, entityId });
      await load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("crm.saveFailed"), "error");
    }
  }

  async function addNote() {
    if (!entityId || !body.trim()) return;
    try {
      await notesApi.create({ body: body.trim(), entityType, entityId });
      setBody("");
      await load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("crm.saveFailed"), "error");
    }
  }

  return (
    <EntityTimelineDrawer
      isOpen={!!entityId}
      title={t("crm.notes")}
      entries={entries}
      noteValue={body}
      noteLabel={t("crm.addNote")}
      addNoteLabel={t("crm.addNote")}
      emptyLabel={t("crm.noActivity")}
      onNoteChange={setBody}
      onAddNote={() => void addNote()}
      onClose={onClose}
      activityForm={<ActivityForm onAdd={addActivity} />}
    />
  );
}
