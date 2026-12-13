import React, { type ReactNode } from 'react';
import { Edit2, MessageSquare, Trash2 } from 'lucide-react';
import { Button } from './Button';

export interface RowActionsProps {
  extra?: ReactNode;
  onNotes?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  notesLabel?: string;
  editLabel?: string;
  deleteLabel?: string;
  className?: string;
}

export const RowActions: React.FC<RowActionsProps> = ({
  extra,
  onNotes,
  onEdit,
  onDelete,
  notesLabel = 'Notes',
  editLabel = 'Edit',
  deleteLabel = 'Delete',
  className = '',
}) => (
  <span className={`ui-row-actions inline-flex items-center gap-1 ${className}`.trim()}>
    {extra}
    {onNotes && (
      <Button size="sm" variant="ghost" aria-label={notesLabel} title={notesLabel} onClick={onNotes}>
        <MessageSquare size={14} aria-hidden="true" />
      </Button>
    )}
    {onEdit && (
      <Button size="sm" variant="ghost" aria-label={editLabel} title={editLabel} onClick={onEdit}>
        <Edit2 size={14} aria-hidden="true" />
      </Button>
    )}
    {onDelete && (
      <Button size="sm" variant="ghost" aria-label={deleteLabel} title={deleteLabel} onClick={onDelete}>
        <Trash2 size={14} aria-hidden="true" />
      </Button>
    )}
  </span>
);
