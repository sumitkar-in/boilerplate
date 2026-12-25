import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, type ServerTableQuery } from "@boilerplate/ui-common";
import { ServerListPage } from "../../../core/components/ServerListPage";
import { ticketPage, type Desk } from "../api";
import { ticketColumns } from "../columns";
import { NewTicketModal } from "./NewTicketModal";
import { TicketModal } from "./TicketModal";

export function TicketList({ desk }: { desk: Desk }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [version, setVersion] = useState(0);
  const load = useCallback(
    (q: ServerTableQuery) => ticketPage(desk, q),
    [desk],
  );
  const own = desk === "me/tickets";
  const changed = () => setVersion((v) => v + 1);
  return (
    <>
      <ServerListPage
        key={`${desk}:${version}`}
        title={t("helpdesk.title")}
        emptyMessage={t("helpdesk.none")}
        searchPlaceholder={t("helpdesk.search")}
        loadFailed={t("helpdesk.failed")}
        load={load}
        columns={ticketColumns(t, !own)}
        rowKey={(r) => r.id}
        toolbar={
          own
            ? () => (
                <Button variant="primary" onClick={() => setAdding(true)}>
                  {t("helpdesk.new")}
                </Button>
              )
            : undefined
        }
        actions={(row) => (
          <Button size="sm" onClick={() => setOpen(row.id)}>
            {t("helpdesk.open")}
          </Button>
        )}
      />
      {adding && (
        <NewTicketModal onClose={() => setAdding(false)} onDone={changed} />
      )}
      {open && (
        <TicketModal
          desk={desk}
          id={open}
          onClose={() => setOpen(null)}
          onChange={changed}
        />
      )}
    </>
  );
}
