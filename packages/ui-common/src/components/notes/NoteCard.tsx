import React, { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Bell,
  Check,
  Copy,
  Edit2,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { ColorSwatchMenu, type SwatchColorOption } from '../ColorSwatchMenu';
import { TagChip } from '../TagChip';

export interface NoteCardData {
  id: string;
  title: string;
  content: string;
  color?: string | null;
  pinned?: boolean;
  status: 'active' | 'archived' | 'trashed';
  labels: string[];
  reminderAt?: string | null;
}

export interface NoteCardLabels {
  pin?: string;
  unpin?: string;
  removeLabel?: string;
  labelPlaceholder?: string;
  addLabel?: string;
  deleteSpaces?: string;
  edit?: string;
  color?: string | null;
  labels?: string;
  reminder?: string;
  copy?: string;
  duplicate?: string;
  restore?: string;
  deleteForever?: string;
  archive?: string;
  unarchive?: string;
  trash?: string;
}

export interface NoteCardProps {
  note: NoteCardData;
  colors: SwatchColorOption[];
  labels?: NoteCardLabels;
  onPatchNote: (patch: Partial<NoteCardData>) => void;
  onEdit: () => void;
  onTrash: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onCopy: () => void;
}

export const NoteCard: React.FC<NoteCardProps> = ({
  note,
  colors,
  labels: uiLabels = {},
  onPatchNote,
  onEdit,
  onTrash,
  onDelete,
  onDuplicate,
  onCopy,
}) => {
  const [labelDraft, setLabelDraft] = useState('');
  const [deleteSpaces, setDeleteSpaces] = useState(false);
  const [showLabels, setShowLabels] = useState(false);
  const [showReminder, setShowReminder] = useState(false);

  function addLabel(text?: string) {
    let cleanText = text !== undefined ? text : labelDraft;
    if (deleteSpaces) cleanText = cleanText.replace(/\s+/g, '');
    cleanText = cleanText.trim();
    if (!cleanText || note.labels.includes(cleanText)) return;
    onPatchNote({ labels: [...note.labels, cleanText] });
    setLabelDraft('');
  }

  return (
    <article className={`notes-card notes-card--${note.color ?? 'default'}`}>
      <div className="notes-card__top">
        <button
          type="button"
          className="notes-icon-button"
          title={note.pinned ? (uiLabels.unpin ?? 'Unpin') : (uiLabels.pin ?? 'Pin')}
          onClick={() => onPatchNote({ pinned: !note.pinned })}
        >
          {note.pinned ? <PinOff size={14} /> : <Pin size={14} />}
        </button>
      </div>

      <button type="button" className="notes-card__content" onClick={onEdit}>
        <h3>{note.title}</h3>
        <p>{note.content}</p>
      </button>

      {(note.labels.length > 0 || note.reminderAt) && (
        <div className="notes-card__chips">
          {note.labels.map((label) => (
            <TagChip
              key={label}
              label={label}
              removeLabel={uiLabels.removeLabel ?? 'Remove label'}
              onRemove={() => onPatchNote({ labels: note.labels.filter((item) => item !== label) })}
            />
          ))}
          {note.reminderAt && (
            <TagChip
              label={new Date(note.reminderAt).toLocaleString()}
              icon={<Bell size={12} aria-hidden="true" />}
            />
          )}
        </div>
      )}

      {showLabels && (
        <div className="notes-inline-panel-container">
          <div className="notes-inline-panel">
            <input
              value={labelDraft}
              onChange={(event) => {
                const val = event.target.value;
                if (val.endsWith(',')) addLabel(val.slice(0, -1));
                else setLabelDraft(deleteSpaces ? val.replace(/\s+/g, '') : val);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ',' || event.key === 'Comma') {
                  event.preventDefault();
                  addLabel();
                }
              }}
              placeholder={uiLabels.labelPlaceholder ?? 'Add label...'}
            />
            <button type="button" onClick={() => addLabel()} title={uiLabels.addLabel ?? 'Add label'}>
              <Check size={14} />
            </button>
          </div>
          <label className="notes-delete-spaces">
            <input
              type="checkbox"
              checked={deleteSpaces}
              onChange={(e) => {
                setDeleteSpaces(e.target.checked);
                if (e.target.checked && labelDraft) setLabelDraft(labelDraft.replace(/\s+/g, ''));
              }}
            />
            <span>{uiLabels.deleteSpaces ?? 'Delete spaces'}</span>
          </label>
        </div>
      )}

      {showReminder && (
        <div className="notes-inline-panel">
          <input
            type="datetime-local"
            value={note.reminderAt ?? ''}
            onChange={(event) => onPatchNote({ reminderAt: event.target.value || null })}
          />
          <button type="button" onClick={() => onPatchNote({ reminderAt: null })}>
            <X size={14} />
          </button>
        </div>
      )}

      <div className="notes-card__footer">
        <div className="notes-card__tools">
          <button type="button" title={uiLabels.edit ?? 'Edit'} onClick={onEdit}><Edit2 size={12} /></button>
          <ColorSwatchMenu colors={colors} label={uiLabels.color ?? 'Color'} onSelect={(color) => onPatchNote({ color })} />
          <button type="button" title={uiLabels.labels ?? 'Labels'} onClick={() => setShowLabels((c) => !c)}><Tag size={12} /></button>
          <button type="button" title={uiLabels.reminder ?? 'Reminder'} onClick={() => setShowReminder((c) => !c)}><Bell size={12} /></button>
          <button type="button" title={uiLabels.copy ?? 'Copy'} onClick={onCopy}><Copy size={12} /></button>
          <button type="button" title={uiLabels.duplicate ?? 'Duplicate'} onClick={onDuplicate}><Plus size={12} /></button>
        </div>
        <div className="notes-card__tools">
          {note.status === 'trashed' ? (
            <>
              <button type="button" title={uiLabels.restore ?? 'Restore'} onClick={() => onPatchNote({ status: 'active' })}><RotateCcw size={12} /></button>
              <button type="button" title={uiLabels.deleteForever ?? 'Delete forever'} onClick={onDelete}><Trash2 size={12} /></button>
            </>
          ) : (
            <>
              <button
                type="button"
                title={note.status === 'archived' ? (uiLabels.unarchive ?? 'Unarchive') : (uiLabels.archive ?? 'Archive')}
                onClick={() => onPatchNote({ status: note.status === 'archived' ? 'active' : 'archived', pinned: false })}
              >
                {note.status === 'archived' ? <ArchiveRestore size={12} /> : <Archive size={12} />}
              </button>
              <button type="button" title={uiLabels.trash ?? 'Move to trash'} onClick={onTrash}><Trash2 size={12} /></button>
            </>
          )}
        </div>
      </div>
    </article>
  );
};
