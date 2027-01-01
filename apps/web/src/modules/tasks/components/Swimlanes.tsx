import type { TaskGroupBy } from "@boilerplate/contracts";
import { Button } from "@boilerplate/ui-common";
import { useContext, type ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { StatusesContext } from "../hooks/useStatuses";
import { Board } from "./Board";
import { compareGroups, useGroupName } from "./grouping";

type Props = ComponentProps<typeof Board> & { groupBy: TaskGroupBy };

/** The board, split into one row per group when a grouping is chosen. */
export function Swimlanes({ groupBy, ...props }: Props) {
  const nameOf = useGroupName(groupBy, props.employeeById);
  const { t } = useTranslation();
  const statuses = useContext(StatusesContext);
  if (groupBy === "none") return <Board {...props} />;
  const columns = Object.entries(props.board.columns);
  const lanes = [
    ...new Set(
      columns
        .flatMap(([, column]) => column.rows)
        .sort(
          (a, b) =>
            compareGroups(groupBy, a, b) || nameOf(a).localeCompare(nameOf(b)),
        )
        .map(nameOf),
    ),
  ];

  return (
    <div className="flex flex-col gap-3">
      {/* Lanes show what is loaded, so loading more is offered once for the whole board. */}
      <div className="flex flex-wrap gap-2">
        {columns
          .filter(([, column]) => column.rows.length < column.total)
          .map(([status, column]) => (
            <Button
              key={status}
              variant="outline"
              size="sm"
              onClick={() => props.board.loadMore(status)}
            >
              {t("tasks.loadMoreIn", {
                status:
                  statuses.find((s) => s.key === status)?.name ?? status,
                shown: column.rows.length,
                total: column.total,
              })}
            </Button>
          ))}
      </div>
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
