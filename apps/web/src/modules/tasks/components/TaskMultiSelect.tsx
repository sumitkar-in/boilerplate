import { MultiSelectList } from "@boilerplate/ui-common";
import type { Employee } from "../../employees/api";

export function TaskMultiSelect({
  title,
  employees,
  selected,
  onChange,
}: {
  title: string;
  employees: Employee[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  return (
    <MultiSelectList
      title={title}
      options={employees.map((employee) => ({
        id: employee.id,
        label: employee.name,
      }))}
      selected={selected}
      onChange={onChange}
    />
  );
}
