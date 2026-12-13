import React from 'react';
import { Button } from "../Button";
import { Checkbox, Input } from "../FormControls";
import { Modal } from "../Modal";
import { MoneyInput } from "../Money";

export interface LeadConvertPayload {
  accountName: string;
  createOpportunity: boolean;
  opportunityName: string;
  amountMinor: string;
}

export interface LeadConvertDialogProps {
  isOpen: boolean;
  leadName: string;
  defaultAccountName?: string;
  defaultAmountMinor?: string;
  isSubmitting?: boolean;
  onClose: () => void;
  onConvert: (payload: LeadConvertPayload) => void;
}

export const LeadConvertDialog: React.FC<LeadConvertDialogProps> = ({
  isOpen,
  leadName,
  defaultAccountName = '',
  defaultAmountMinor = '0',
  isSubmitting = false,
  onClose,
  onConvert,
}) => {
  const [accountName, setAccountName] = React.useState(defaultAccountName);
  const [createOpportunity, setCreateOpportunity] = React.useState(true);
  const [opportunityName, setOpportunityName] = React.useState(leadName);
  const [amountMinor, setAmountMinor] = React.useState(defaultAmountMinor);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={'Convert lead'}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {'Cancel'}
          </Button>
          <Button
            isLoading={isSubmitting}
            onClick={() =>
              onConvert({ accountName, createOpportunity, opportunityName, amountMinor })
            }
          >
            {'Convert'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <Input
          label={'Account name'}
          value={accountName}
          onChange={(e) => setAccountName(e.target.value)}
        />
        <Checkbox
          label={'Create opportunity'}
          checked={createOpportunity}
          onChange={(e) => setCreateOpportunity(e.target.checked)}
        />
        {createOpportunity && (
          <>
            <Input
              label={'Opportunity name'}
              value={opportunityName}
              onChange={(e) => setOpportunityName(e.target.value)}
            />
            <MoneyInput
              label={'Expected value'}
              value={amountMinor}
              onChange={setAmountMinor}
            />
          </>
        )}
      </div>
    </Modal>
  );
};
