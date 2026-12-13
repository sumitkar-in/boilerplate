import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Select } from "@boilerplate/ui-common";
import { useBranches } from "./useBranches";

type Props = { value: string; onChange: (branchId: string) => void };

/**
 * Branch of a voucher: optional, unless the user is limited to some branches (then it is one of theirs). Shows nothing
 * when there is no branch to pick, so single-site books look as before.
 */
export function BranchSelect({ value, onChange }: Props) {
  const { t } = useTranslation();
  const { branches, restricted } = useBranches(true);
  const only = restricted && branches.length === 1 ? branches[0].id : "";
  // A user limited to one branch posts to it without having to pick.
  useEffect(() => {
    if (only && !value) onChange(only);
  }, [only, value, onChange]);
  if (branches.length === 0) return null;
  return (
    <Select
      label={t("accounting.branch.label")}
      value={value}
      options={[
        {
          value: "",
          label: t(
            restricted ? "accounting.branch.choose" : "accounting.branch.none",
          ),
        },
        ...branches.map((b) => ({ value: b.id, label: `${b.code} ${b.name}` })),
      ]}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
