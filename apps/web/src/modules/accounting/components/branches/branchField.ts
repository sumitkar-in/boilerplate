import type { TFunction } from "i18next";
import type { SchemaFieldSpec } from "@boilerplate/ui-common";
import type { Branch } from "../../api/branches";

/**
 * The branch field of a schema form; empty when there is no branch to pick. Required for a user limited to some
 * branches (ADR 0092), whose `branches` are already only theirs.
 */
export function branchField(
  t: TFunction,
  branches: readonly Branch[],
  restricted = false,
): SchemaFieldSpec[] {
  if (branches.length === 0) return [];
  return [
    {
      key: "branchId",
      label: t("accounting.branch.label"),
      type: "select",
      required: restricted,
      options: [
        {
          value: "",
          label: t(
            restricted ? "accounting.branch.choose" : "accounting.branch.none",
          ),
        },
        ...branches.map((b) => ({ value: b.id, label: `${b.code} ${b.name}` })),
      ],
    },
  ];
}
