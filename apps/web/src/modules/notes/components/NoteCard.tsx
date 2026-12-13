import { useTranslation } from "react-i18next";
import { NoteCard as UiNoteCard } from "@boilerplate/ui-common";
import type { Note } from "../api";
import { NOTE_COLORS, type NotePatch } from "./types";

export function NoteCard({
  note,
  onPatchNote,
  onEdit,
  onTrash,
  onDelete,
  onDuplicate,
  onCopy,
}: {
  note: Note;
  onPatchNote: (id: string, patch: NotePatch) => void;
  onEdit: (note: Note) => void;
  onTrash: (id: string) => void;
  onDelete: (id: string) => void;
  onDuplicate: (note: Note) => void;
  onCopy: (note: Note) => void;
}) {
  const { t } = useTranslation();
  return (
    <UiNoteCard
      note={note}
      colors={NOTE_COLORS}
      labels={{
        pin: t("notes.pin"),
        unpin: t("notes.unpin"),
        removeLabel: t("notes.removeLabel"),
        labelPlaceholder: t("notes.labelPlaceholder"),
        addLabel: t("notes.addLabel"),
        edit: t("notes.edit"),
        color: t("notes.color"),
        labels: t("notes.labels"),
        reminder: t("notes.reminder"),
        copy: t("notes.copy"),
        duplicate: t("notes.duplicate"),
        restore: t("notes.restore"),
        deleteForever: t("notes.deleteForever"),
        archive: t("notes.archive"),
        unarchive: t("notes.unarchive"),
        trash: t("notes.trash"),
      }}
      onPatchNote={(patch) =>
        onPatchNote(note.id, { ...patch, color: patch.color ?? undefined })
      }
      onEdit={() => onEdit(note)}
      onTrash={() => onTrash(note.id)}
      onDelete={() => onDelete(note.id)}
      onDuplicate={() => onDuplicate(note)}
      onCopy={() => onCopy(note)}
    />
  );
}
