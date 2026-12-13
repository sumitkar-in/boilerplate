import { NoteSection as UiNoteSection } from "@boilerplate/ui-common";
import type { Note } from "../api";
import { NoteCard } from "./NoteCard";
import type { NotePatch, ViewMode } from "./types";

export function NoteSection({
  title,
  notes,
  viewMode,
  onPatchNote,
  onEdit,
  onTrash,
  onDelete,
  onDuplicate,
  onCopy,
}: {
  title: string;
  notes: Note[];
  viewMode: ViewMode;
  onPatchNote: (id: string, patch: NotePatch) => void;
  onEdit: (note: Note) => void;
  onTrash: (id: string) => void;
  onDelete: (id: string) => void;
  onDuplicate: (note: Note) => void;
  onCopy: (note: Note) => void;
}) {
  return (
    <UiNoteSection
      title={title}
      viewMode={viewMode}
      isEmpty={notes.length === 0}
    >
      {notes.map((note) => (
        <NoteCard
          key={note.id}
          note={note}
          onPatchNote={onPatchNote}
          onEdit={onEdit}
          onTrash={onTrash}
          onDelete={onDelete}
          onDuplicate={onDuplicate}
          onCopy={onCopy}
        />
      ))}
    </UiNoteSection>
  );
}
