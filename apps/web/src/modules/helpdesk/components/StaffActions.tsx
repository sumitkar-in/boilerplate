import { useTranslation } from "react-i18next";
import { Button, Select } from "@boilerplate/ui-common";
import { HELPDESK_PRIORITIES, HELPDESK_STATUSES } from "@boilerplate/contracts";
import type { TicketDetail } from "../api";

export function StaffActions({
  ticket,
  update,
}: {
  ticket: TicketDetail;
  update: (body: object) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  return (
    <div className="my-3 flex flex-wrap items-end gap-3">
      <Select
        label={t("helpdesk.status")}
        value={ticket.status}
        onChange={(e) => void update({ status: e.target.value })}
        options={HELPDESK_STATUSES.map((value) => ({
          value,
          label: t(`helpdesk.statuses.${value}`),
        }))}
      />
      <Select
        label={t("helpdesk.priority")}
        value={ticket.priority}
        onChange={(e) => void update({ priority: e.target.value })}
        options={HELPDESK_PRIORITIES.map((value) => ({
          value,
          label: t(`helpdesk.priorities.${value}`),
        }))}
      />
      <Button onClick={() => void update({ mine: !ticket.takenByMe })}>
        {t(ticket.takenByMe ? "helpdesk.release" : "helpdesk.take")}
      </Button>
    </div>
  );
}
