import { useTranslation } from "react-i18next";
import { Select } from "@boilerplate/ui-common";
import { useBranches } from "./useBranches";

type Props = { value: string; onChange: (branchId: string) => void };

/** Report filter: all branches (empty), the vouchers without a branch ("none"), or one branch. */
export function BranchFilterSelect({ value, onChange }: Props) {
  const { t } = useTranslation();
  const { branches, restricted } = useBranches(false);
  return (
    <Select
      label={t("accounting.branch.label")}
      value={value}
      options={[
        {
          value: "",
          label: t(
            restricted ? "accounting.branch.allMine" : "accounting.branch.all",
          ),
        },
        ...(restricted
          ? []
          : [{ value: "none", label: t("accounting.branch.none") }]),
        ...branches.map((b) => ({ value: b.id, label: `${b.code} ${b.name}` })),
      ]}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
