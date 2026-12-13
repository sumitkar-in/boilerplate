import React from 'react';
import { Input } from "../FormControls";
import { FormulaEditor } from './FormulaEditor';

export interface ComponentFormulaEditorProps {
  componentName: string;
  formula: string;
  variables: string[];
  validationError?: string | null;
  onNameChange: (name: string) => void;
  onFormulaChange: (formula: string) => void;
}

export const ComponentFormulaEditor: React.FC<ComponentFormulaEditorProps> = ({
  componentName,
  formula,
  variables,
  validationError,
  onNameChange,
  onFormulaChange,
}) => {

  return (
    <div className="flex flex-col gap-3">
      <Input
        label={'Component name'}
        value={componentName}
        onChange={(e) => onNameChange(e.target.value)}
      />
      <FormulaEditor
        value={formula}
        variables={variables}
        validationError={validationError}
        onChange={onFormulaChange}
      />
    </div>
  );
};
