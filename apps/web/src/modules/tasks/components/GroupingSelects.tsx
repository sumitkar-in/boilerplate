import {
  TASK_GROUPING_FIELDS,
  TASK_GROUPING_KINDS,
} from "@boilerplate/contracts";
import { Select } from "@boilerplate/ui-common";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import { GroupingsContext } from "../hooks/useGroupings";

type Field = (typeof TASK_GROUPING_FIELDS)[keyof typeof TASK_GROUPING_FIELDS];

/** One picker for each kind of group the project has made. */
export function GroupingSelects({
  value,
  emptyLabel,
  onChange,
}: {
  value: Partial<Record<Field, string | null>>;
  emptyLabel: string;
  onChange: (patch: Partial<Record<Field, string>>) => void;
}) {
  const { t } = useTranslation();
  const groupings = useContext(GroupingsContext);
  return (
    <>
      {TASK_GROUPING_KINDS.map((kind) => {
        const options = groupings.filter((g) => g.kind === kind);
        const field = TASK_GROUPING_FIELDS[kind];
        if (!options.length) return null;
        return (
          <Select
            key={kind}
            label={t(`tasks.grouping.kind.${kind}`)}
            value={value[field] ?? ""}
            options={[
              { value: "", label: emptyLabel },
              ...options.map((g) => ({ value: g.id, label: g.name })),
            ]}
            onChange={(event) => onChange({ [field]: event.target.value })}
          />
        );
      })}
    </>
  );
}
