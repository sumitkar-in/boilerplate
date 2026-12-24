import { useEffect, useMemo, useState } from "react";
import { listEmployees, type Employee } from "../../employees/api";

// The API caps a page at 500 rows.
const DROPDOWN_LIMIT = 500;

export function useEmployees() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  useEffect(() => {
    listEmployees({ limit: DROPDOWN_LIMIT }).then(
      (result) => setEmployees(result.rows),
      () => setEmployees([]),
    );
  }, []);
  const byId = useMemo(
    () => new Map(employees.map((employee) => [employee.id, employee])),
    [employees],
  );
  return { employees, byId };
}
