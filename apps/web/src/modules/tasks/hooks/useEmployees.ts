import { useEffect, useMemo, useState } from "react";
import { listEmployees, type Employee } from "../../employees/api";

// The API caps a page at 500 rows.
const PAGE = 500;

async function everyone() {
  const people: Employee[] = [];
  for (;;) {
    const page = await listEmployees({ limit: PAGE, offset: people.length });
    people.push(...page.rows);
    if (!page.rows.length || people.length >= page.total) return people;
  }
}

export function useEmployees() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  useEffect(() => {
    let left = false;
    everyone().then(
      (people) => !left && setEmployees(people),
      () => !left && setEmployees([]),
    );
    return () => {
      left = true;
    };
  }, []);
  const byId = useMemo(
    () => new Map(employees.map((employee) => [employee.id, employee])),
    [employees],
  );
  return { employees, byId };
}
