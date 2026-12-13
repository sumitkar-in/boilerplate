import React, { useState } from 'react';
import { Button } from '../Button';
import { Input, Select } from '../FormControls';
import { Modal } from '../Modal';
import { MoneyInput } from '../Money';

export interface DealStageOption {
  id: string;
  name: string;
}

export interface DealFormModalProps {
  isOpen: boolean;
  stages: DealStageOption[];
  isSubmitting: boolean;
  currency?: string;
  modalTitle?: string;
  titleLabel?: string;
  stageLabel?: string;
  amountLabel?: string;
  cancelLabel?: string;
  saveLabel?: string;
  onClose: () => void;
  onSubmit: (values: {
    title: string;
    stageId: string;
    amountMinor: string;
    currency: string;
  }) => void;
}

export const DealFormModal: React.FC<DealFormModalProps> = ({
  isOpen,
  stages,
  isSubmitting,
  currency = 'INR',
  modalTitle = 'Create Deal',
  titleLabel = 'Title',
  stageLabel = 'Stage',
  amountLabel = 'Amount',
  cancelLabel = 'Cancel',
  saveLabel = 'Save',
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [stageId, setStageId] = useState('');
  const [amountMinor, setAmountMinor] = useState('0');
  const chosenStage = stageId || stages[0]?.id || '';

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={modalTitle}>
      <form
        className="ui-form"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit({
            title: title.trim(),
            stageId: chosenStage,
            amountMinor,
            currency,
          });
        }}
      >
        <Input
          label={titleLabel}
          value={title}
          required
          onChange={(e) => setTitle(e.target.value)}
        />
        <Select
          label={stageLabel}
          value={chosenStage}
          options={stages.map((s) => ({ value: s.id, label: s.name }))}
          onChange={(e) => setStageId(e.target.value)}
        />
        <MoneyInput
          label={amountLabel}
          value={amountMinor}
          currency={currency}
          onChange={setAmountMinor}
        />
        <div className="ui-form__actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting || !title.trim() || !chosenStage}
          >
            {saveLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
