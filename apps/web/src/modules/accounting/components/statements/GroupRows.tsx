import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronRight } from "lucide-react";
import { MoneyDisplay } from "@boilerplate/ui-common";
import type { StatementGroup } from "../../api/statements";

type Props = {
  group: StatementGroup;
  depth: number;
  currency?: string;
  linkTo: (ledgerId: string) => string;
};

const indent = (depth: number) => ({
  paddingInlineStart: `${depth * 20 + 12}px`,
});

/** A group with its subtotal; opening it shows its ledgers and child groups. Top-level groups start open. */
export function GroupRows({ group, depth, currency, linkTo }: Props) {
  const [open, setOpen] = useState(depth === 0);
  const Icon = open ? ChevronDown : ChevronRight;
  return (
    <>
      <tr>
        <td style={indent(depth)}>
          <button
            type="button"
            aria-expanded={open}
            className="inline-flex items-center gap-1 font-semibold"
            onClick={() => setOpen(!open)}
          >
            <Icon size={14} aria-hidden="true" />
            {group.name}
          </button>
        </td>
        <td className="text-right font-semibold">
          <MoneyDisplay minorUnits={group.amountMinor} currency={currency} />
        </td>
      </tr>
      {open &&
        group.ledgers.map((l) => (
          <tr key={l.id}>
            <td style={indent(depth + 1)}>
              {l.code} {l.name}
            </td>
            <td className="text-right">
              <Link className="underline" to={linkTo(l.id)}>
                <MoneyDisplay minorUnits={l.amountMinor} currency={currency} />
              </Link>
            </td>
          </tr>
        ))}
      {open &&
        group.children.map((child) => (
          <GroupRows
            key={child.id}
            group={child}
            depth={depth + 1}
            currency={currency}
            linkTo={linkTo}
          />
        ))}
    </>
  );
}
