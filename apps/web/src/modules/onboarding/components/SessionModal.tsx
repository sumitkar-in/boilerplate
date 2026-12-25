import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Checkbox, Input, Modal } from "@boilerplate/ui-common";
import { scheduleSession, type Task } from "../api/onboarding";
import { useAct } from "./useAct";

export function SessionModal({
  task,
  people,
  onClose,
  onDone,
}: {
  task: Task;
  people: { id: string; name: string }[];
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const act = useAct();
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [location, setLocation] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);

  async function submit() {
    const body = {
      startsAt: new Date(startsAt).toISOString(),
      endsAt: new Date(endsAt).toISOString(),
      location,
      attendeeUserIds: chosen,
    };
    if (!(await act(() => scheduleSession(task.id, body)))) return;
    onDone();
    onClose();
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={task.title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("onboarding.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={!startsAt || !endsAt}
            onClick={() => void submit()}
          >
            {t("onboarding.save")}
          </Button>
        </>
      }
    >
      <Input
        type="datetime-local"
        label={t("onboarding.session.startsAt")}
        value={startsAt}
        onChange={(e) => setStartsAt(e.target.value)}
      />
      <Input
        type="datetime-local"
        label={t("onboarding.session.endsAt")}
        value={endsAt}
        onChange={(e) => setEndsAt(e.target.value)}
      />
      <Input
        label={t("onboarding.session.location")}
        value={location}
        maxLength={512}
        onChange={(e) => setLocation(e.target.value)}
      />
      <p className="text-sm mt-2">{t("onboarding.session.attendees")}</p>
      {people.map((person) => (
        <Checkbox
          key={person.id}
          id={`attendee-${person.id}`}
          label={person.name}
          checked={chosen.includes(person.id)}
          onChange={(e) =>
            setChosen(
              e.target.checked
                ? [...chosen, person.id]
                : chosen.filter((id) => id !== person.id),
            )
          }
        />
      ))}
    </Modal>
  );
}
