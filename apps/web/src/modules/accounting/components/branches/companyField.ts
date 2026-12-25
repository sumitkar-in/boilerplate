import { useEffect, useState } from "react";
import type { TFunction } from "i18next";
import type { SchemaFieldSpec } from "@boilerplate/ui-common";
import type { Branch } from "../../api/branches";
import { listCompanies, type Company } from "../../api/companies";

export function useCompanies() {
  const [companies, setCompanies] = useState<Company[]>([]);
  useEffect(() => {
    listCompanies().then(setCompanies, () => setCompanies([]));
  }, []);
  return companies;
}

/** The company of a branch. With no further company there is nothing to choose, and the field stays away. */
export function companyField(
  t: TFunction,
  companies: Company[],
  branch: Branch | null,
): SchemaFieldSpec[] {
  if (!companies.length) return [];
  return [
    {
      key: "entityId",
      label: t("accounting.companies.of"),
      type: "select",
      options: [
        { value: "", label: t("accounting.companies.main") },
        ...companies
          .filter((c) => c.isActive || c.id === branch?.entityId)
          .map((c) => ({ value: c.id, label: c.name })),
      ],
    },
  ];
}
