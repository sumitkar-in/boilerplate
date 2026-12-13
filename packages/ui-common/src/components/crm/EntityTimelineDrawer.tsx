import React, { type ReactNode } from 'react';
import { Button } from '../Button';
import { Drawer } from '../Drawer';
import { Textarea } from '../FormControls';
import { Timeline, type TimelineEntry } from '../Timeline';

export interface EntityTimelineDrawerProps {
  isOpen: boolean;
  title?: string;
  entries: TimelineEntry[];
  noteValue: string;
  noteLabel?: string;
  addNoteLabel?: string;
  emptyLabel?: string;
  onNoteChange: (value: string) => void;
  onAddNote: () => void;
  onClose: () => void;
  activityForm?: ReactNode;
}

export const EntityTimelineDrawer: React.FC<EntityTimelineDrawerProps> = ({
  isOpen,
  title = 'Notes & Activity',
  entries,
  noteValue,
  noteLabel = 'Add Note',
  addNoteLabel = 'Add Note',
  emptyLabel = 'No activity yet',
  onNoteChange,
  onAddNote,
  onClose,
  activityForm,
}) => (
  <Drawer isOpen={isOpen} onClose={onClose} title={title} width="420px">
    <div className="ui-stack flex flex-col gap-4">
      <Textarea
        label={noteLabel}
        value={noteValue}
        rows={3}
        onChange={(e) => onNoteChange(e.target.value)}
      />
      <Button
        variant="primary"
        size="sm"
        disabled={!noteValue.trim()}
        onClick={onAddNote}
      >
        {addNoteLabel}
      </Button>
      {activityForm}
      <Timeline entries={entries} emptyLabel={emptyLabel} />
    </div>
  </Drawer>
);
