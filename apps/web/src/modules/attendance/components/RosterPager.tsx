import { useTranslation } from "react-i18next";
import { Button, type useServerTable } from "@boilerplate/ui-common";

type Props = { table: ReturnType<typeof useServerTable>; total: number };

/** Search and paging for the grid, which pages by person. */
export function RosterPager({ table, total }: Props) {
  const { t } = useTranslation();
  const last = Math.max(0, Math.ceil(total / table.pageSize) - 1);
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <input
        className="ui-input min-w-48 flex-1"
        aria-label={t("attendance.searchPeople")}
        placeholder={t("attendance.searchPeople")}
        value={table.search}
        onChange={(e) => table.setSearch(e.target.value)}
      />
      <Button
        size="sm"
        disabled={table.page === 0}
        onClick={() => table.setPage(table.page - 1)}
      >
        {t("attendance.previous")}
      </Button>
      <span className="whitespace-nowrap">
        {table.page + 1} / {last + 1}
      </span>
      <Button
        size="sm"
        disabled={table.page >= last}
        onClick={() => table.setPage(table.page + 1)}
      >
        {t("attendance.next")}
      </Button>
    </div>
  );
}
