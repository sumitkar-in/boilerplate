import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Modal, useAsyncData, useToast } from "@boilerplate/ui-common";
import { getTicket, replyTicket, updateTicket, type Desk } from "../api";
import { ReplyForm } from "./ReplyForm";
import { StaffActions } from "./StaffActions";

type Props = {
  desk: Desk;
  id: string;
  onClose: () => void;
  onChange: () => void;
};

export function TicketModal({ desk, id, onClose, onChange }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const load = useCallback(() => getTicket(desk, id), [desk, id]);
  const { data, reload } = useAsyncData(load, t("helpdesk.failed"));
  const staff = desk !== "me/tickets";

  async function attempt(work: () => Promise<unknown>) {
    try {
      await work();
      await reload();
      return true;
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("helpdesk.failed"), "error");
      return false;
    }
  }

  if (!data) return null;
  return (
    <Modal isOpen title={data.subject} onClose={() => (onChange(), onClose())}>
      <p>
        {[
          data.employeeName,
          t(`helpdesk.categories.${data.category}`),
          t(`helpdesk.statuses.${data.status}`),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <p className="whitespace-pre-wrap">{data.body}</p>
      <ul>
        {data.replies.map((r) => (
          <li key={r.id} className="whitespace-pre-wrap">
            <strong>{new Date(r.createdAt).toLocaleString()}</strong>
            {r.internal && ` (${t("helpdesk.internal")})`} {r.body}
          </li>
        ))}
      </ul>
      {staff && (
        <StaffActions
          ticket={data}
          update={(body) => attempt(() => updateTicket(desk, id, body))}
        />
      )}
      {data.status !== "closed" && (
        <ReplyForm
          staff={staff}
          send={(body) => attempt(() => replyTicket(desk, id, body))}
        />
      )}
    </Modal>
  );
}
