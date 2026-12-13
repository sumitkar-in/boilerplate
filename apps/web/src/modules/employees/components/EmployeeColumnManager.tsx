import { useTranslation } from "react-i18next";
import {
  ColumnManagerModal,
  type ColumnManagerItem,
} from "@boilerplate/ui-common";
import type { EmployeeCustomField, EmployeeCustomFieldInput } from "../api";
import type { EmployeeColumn } from "./useEmployeeColumns";

type EmployeeColumnManagerProps = {
  isOpen: boolean;
  columns: EmployeeColumn[];
  visibleColumns: string[];
  customFields: EmployeeCustomField[];
  onClose: () => void;
  onToggleColumn: (columnKey: string) => void;
  onShowAll: () => void;
  onAddField: (input: EmployeeCustomFieldInput) => Promise<unknown>;
  onRenameField: (id: string, label: string) => Promise<unknown>;
  onRemoveField: (id: string) => void;
};

export function EmployeeColumnManager({
  isOpen,
  columns,
  visibleColumns,
  customFields,
  onClose,
  onToggleColumn,
  onShowAll,
  onAddField,
  onRenameField,
  onRemoveField,
}: EmployeeColumnManagerProps) {
  const { t } = useTranslation();
  const dataColumns = columns.filter((column) => column.kind !== "actions");
  const visibleCount = dataColumns.filter((column) =>
    visibleColumns.includes(column.key),
  ).length;
  const fieldByColumnKey = new Map(
    customFields.map((field) => [`custom:${field.fieldKey}`, field]),
  );

  const items: ColumnManagerItem[] = columns.map((column) => {
    const field = fieldByColumnKey.get(column.key);
    return {
      key: column.key,
      title: column.title,
      kind: column.kind,
      customFieldId: field?.id,
      customFieldLabel: field?.label,
      typeBadge: field
        ? t(
            `employees.type${field.type.charAt(0).toUpperCase()}${field.type.slice(1)}`,
          )
        : t("employees.builtinBadge"),
    };
  });

  return (
    <ColumnManagerModal
      isOpen={isOpen}
      title={t("employees.manageColumns")}
      doneLabel={t("employees.done")}
      visibleCountLabel={t("employees.visibleCount", {
        visible: visibleCount,
        total: dataColumns.length,
      })}
      showAllLabel={t("employees.showAll")}
      availableColumnsAriaLabel={t("employees.availableColumns")}
      advancedToggleLabel={t("employees.advancedToggle")}
      hideColumnTitle={t("employees.hideColumn")}
      showColumnTitle={t("employees.showColumn")}
      renameFieldAriaLabel={t("employees.renameField")}
      saveTitle={t("employees.save")}
      cancelTitle={t("employees.cancel")}
      removeColumnTitle={t("employees.removeColumn")}
      columns={items}
      visibleColumns={visibleColumns}
      onClose={onClose}
      onToggleColumn={onToggleColumn}
      onShowAll={onShowAll}
      onAddField={(input) => onAddField(input)}
      onRenameField={onRenameField}
      onRemoveField={onRemoveField}
      customFieldCreatorProps={{
        hintText: t("employees.advancedHint"),
        labelText: t("employees.customFieldLabel"),
        placeholderText: t("employees.customFieldPlaceholder"),
        typeLabelText: t("employees.customFieldType"),
        optionsLabelText: t("employees.customFieldOptions"),
        optionsPlaceholderText: t("employees.customFieldOptionsPlaceholder"),
        optionsHelperText: t("employees.customFieldOptionsHint"),
        addLabel: t("employees.addField"),
        savingLabel: t("employees.saving"),
        typeLabels: {
          text: t("employees.typeText"),
          number: t("employees.typeNumber"),
          date: t("employees.typeDate"),
          select: t("employees.typeSelect"),
        },
      }}
    />
  );
}
