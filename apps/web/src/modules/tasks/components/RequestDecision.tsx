import { useBusy } from "../hooks/useBusy";
import { TASK_REQUEST_LIMITS } from "@boilerplate/contracts";
import { Button, Input } from "@boilerplate/ui-common";
import { Check, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { acceptRequest, declineRequest } from "../api";
import { useAction } from "../hooks/useAction";

/** Accept, or decline with the reason the requester will read. */
export function RequestDecision({
  id,
  title,
  onDone,
}: {
  id: string;
  title: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const send = (action: () => Promise<unknown>) =>
    void once(() => run(action).then((ok) => ok && onDone()));

  if (declining)
    return (
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          send(() => declineRequest(id, note));
        }}
      >
        <Input
          label={t("tasks.requests.reason")}
          required
          autoFocus
          maxLength={TASK_REQUEST_LIMITS.note}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <Button type="submit" size="sm" variant="outline" disabled={busy}>
          {t("tasks.requests.decline")}
        </Button>
      </form>
    );
  return (
    <div className="flex gap-2">
      <Button
        size="sm"
        disabled={busy}
        aria-label={`${t("tasks.requests.accept")}: ${title}`}
        onClick={() => send(() => acceptRequest(id))}
      >
        <Check size={13} aria-hidden="true" /> {t("tasks.requests.accept")}
      </Button>
      <Button
        size="sm"
        variant="outline"
        aria-label={`${t("tasks.requests.decline")}: ${title}`}
        onClick={() => setDeclining(true)}
      >
        <X size={13} aria-hidden="true" /> {t("tasks.requests.decline")}
      </Button>
    </div>
  );
}
