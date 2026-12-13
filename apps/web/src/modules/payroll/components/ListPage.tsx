import { useTranslation } from "react-i18next";
import {
  ServerListPage,
  type AdvancedTableColumn,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import type { ListResult } from "../api/payroll";

type Props<T> = {
  i18n: string;
  load: (q: ServerTableQuery) => Promise<ListResult<T>>;
  columns: AdvancedTableColumn<T>[];
  rowKey: (row: T) => string;
  toolbar?: (reload: () => Promise<unknown>) => React.ReactNode;
  actions?: (row: T, reload: () => Promise<unknown>) => React.ReactNode;
};

/** A server-searched, server-paged list: the shared list page with this module's translations. */
export function ListPage<T>({ i18n, ...rest }: Props<T>) {
  const { t } = useTranslation();
  return (
    <ServerListPage<T>
      title={t(`${i18n}.title`)}
      emptyMessage={t(`${i18n}.empty`)}
      searchPlaceholder={t("payroll.search")}
      loadFailed={t("payroll.loadFailed")}
      {...rest}
    />
  );
}
