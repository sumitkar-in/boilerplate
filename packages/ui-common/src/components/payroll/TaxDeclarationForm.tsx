import React from 'react';
import { Button } from "../Button";
import { Card } from "../FeedbackContainers";
import { FileUpload } from "../FileUpload";
import { MoneyInput } from "../Money";
import { Select } from "../FormControls";

export interface TaxDeclarationPayload {
  section: string;
  amountMinor: string;
  proofFile: File | null;
}

export interface TaxDeclarationFormProps {
  sections: Array<{ value: string; label: string }>;
  currency?: string;
  isSubmitting?: boolean;
  onSubmit: (payload: TaxDeclarationPayload) => void;
}

export const TaxDeclarationForm: React.FC<TaxDeclarationFormProps> = ({
  sections,
  currency = 'INR',
  isSubmitting = false,
  onSubmit,
}) => {
  const [section, setSection] = React.useState(sections[0]?.value ?? '');
  const [amountMinor, setAmountMinor] = React.useState('0');
  const [proofFile, setProofFile] = React.useState<File | null>(null);

  return (
    <Card title={'Tax declaration'}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit({ section, amountMinor, proofFile });
        }}
      >
        <Select
          label={'Section'}
          value={section}
          options={sections}
          onChange={(e) => setSection(e.target.value)}
        />
        <MoneyInput
          label={'Declared amount'}
          value={amountMinor}
          currency={currency}
          onChange={setAmountMinor}
        />
        <FileUpload
          label={'Supporting proof'}
          accept={['application/pdf', 'image/png', 'image/jpeg']}
          selectedFile={proofFile}
          onFileSelect={setProofFile}
        />
        <div className="flex justify-end">
          <Button type="submit" isLoading={isSubmitting}>
            {'Submit declaration'}
          </Button>
        </div>
      </form>
    </Card>
  );
};
