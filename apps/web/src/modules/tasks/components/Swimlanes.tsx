import type { TaskGroupBy } from "@boilerplate/contracts";
import type { ComponentProps } from "react";
import { Board } from "./Board";
import { useGroupName } from "./grouping";

type Props = ComponentProps<typeof Board> & { groupBy: TaskGroupBy };

/** The board, split into one row per group when a grouping is chosen. */
export function Swimlanes({ groupBy, ...props }: Props) {
  const nameOf = useGroupName(groupBy, props.employeeById);
  if (groupBy === "none") return <Board {...props} />;
  const columns = Object.entries(props.board.columns);
  const lanes = [
    ...new Set(columns.flatMap(([, column]) => column.rows.map(nameOf))),
  ].sort();

  return (
    <div className="flex flex-col gap-3">
      {lanes.map((lane) => (
        <section key={lane} aria-label={lane}>
          <h3 className="text-sm font-semibold">{lane}</h3>
          <Board
            {...props}
            lane
            board={{
              ...props.board,
              columns: Object.fromEntries(
                columns.map(([status, column]) => {
                  const rows = column.rows.filter((t) => nameOf(t) === lane);
                  return [status, { rows, total: rows.length }];
                }),
              ),
            }}
          />
        </section>
      ))}
    </div>
  );
}
