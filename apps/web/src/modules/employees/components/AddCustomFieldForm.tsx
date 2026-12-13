import { useTranslation } from 'react-i18next';
import { CustomFieldCreator } from '@boilerplate/ui-common';
import type { EmployeeCustomFieldInput } from '../api';

type AddCustomFieldFormProps = {
  onAdd: (input: EmployeeCustomFieldInput) => Promise<unknown>;
};

export function AddCustomFieldForm({ onAdd }: AddCustomFieldFormProps) {
  const { t } = useTranslation();

  return (
    <CustomFieldCreator
      onAdd={(input) => onAdd(input)}
      hintText={t('employees.advancedHint')}
      labelText={t('employees.customFieldLabel')}
      placeholderText={t('employees.customFieldPlaceholder')}
      typeLabelText={t('employees.customFieldType')}
      optionsLabelText={t('employees.customFieldOptions')}
      optionsPlaceholderText={t('employees.customFieldOptionsPlaceholder')}
      optionsHelperText={t('employees.customFieldOptionsHint')}
      addLabel={t('employees.addField')}
      savingLabel={t('employees.saving')}
      typeLabels={{
        text: t('employees.typeText'),
        number: t('employees.typeNumber'),
        date: t('employees.typeDate'),
        select: t('employees.typeSelect'),
      }}
    />
  );
}
