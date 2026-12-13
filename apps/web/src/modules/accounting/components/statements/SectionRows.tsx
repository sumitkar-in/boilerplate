import { MoneyDisplay } from "@boilerplate/ui-common";
import type { StatementSection } from "../../api/statements";
import { GroupRows } from "./GroupRows";

type Props = {
  title: string;
  section: StatementSection;
  currency?: string;
  linkTo: (ledgerId: string) => string;
};

export function TotalRow({
  label,
  minor,
  currency,
}: {
  label: string;
  minor: string;
  currency?: string;
}) {
  return (
    <tr>
      <th className="text-left">{label}</th>
      <th className="text-right">
        <MoneyDisplay minorUnits={minor} currency={currency} />
      </th>
    </tr>
  );
}

/** One side of a statement: heading with its total, then the group tree. */
export function SectionRows({ title, section, currency, linkTo }: Props) {
  return (
    <>
      <TotalRow label={title} minor={section.totalMinor} currency={currency} />
      {section.groups.map((g) => (
        <GroupRows
          key={g.id}
          group={g}
          depth={0}
          currency={currency}
          linkTo={linkTo}
        />
      ))}
    </>
  );
}
