import React from 'react';
import { Button } from '../Button';
import { Input, Textarea } from '../FormControls';
import { Modal } from '../Modal';

export interface NoteDraftValue {
  title: string;
  content: string;
}

export interface NoteComposerModalProps {
  open: boolean;
  value: NoteDraftValue;
  isSubmitting: boolean;
  modalTitle?: string;
  titleLabel?: string;
  titlePlaceholder?: string;
  contentLabel?: string;
  contentPlaceholder?: string;
  cancelLabel?: string;
  saveLabel?: string;
  savingLabel?: string;
  onChange: (value: NoteDraftValue) => void;
  onCancel: () => void;
  onSave: () => void;
}

export const NoteComposerModal: React.FC<NoteComposerModalProps> = ({
  open,
  value,
  isSubmitting,
  modalTitle = 'Create Note',
  titleLabel = 'Title',
  titlePlaceholder = 'Note title',
  contentLabel = 'Content',
  contentPlaceholder = 'Write a note...',
  cancelLabel = 'Cancel',
  saveLabel = 'Save',
  savingLabel = 'Saving...',
  onChange,
  onCancel,
  onSave,
}) => (
  <Modal
    isOpen={open}
    onClose={onCancel}
    title={modalTitle}
    footer={
      <>
        <Button variant="ghost" onClick={onCancel} disabled={isSubmitting}>
          {cancelLabel}
        </Button>
        <Button variant="primary" onClick={onSave} disabled={isSubmitting}>
          {isSubmitting ? savingLabel : saveLabel}
        </Button>
      </>
    }
  >
    <Input
      label={titleLabel}
      value={value.title}
      onChange={(event) => onChange({ ...value, title: event.target.value })}
      placeholder={titlePlaceholder}
    />
    <Textarea
      label={contentLabel}
      value={value.content}
      onChange={(event) => onChange({ ...value, content: event.target.value })}
      rows={6}
      placeholder={contentPlaceholder}
      required
    />
  </Modal>
);
