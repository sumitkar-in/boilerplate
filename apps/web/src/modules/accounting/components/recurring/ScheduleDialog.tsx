import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RECURRING_FREQUENCIES } from "@boilerplate/contracts";
import { Button, Modal, Select } from "@boilerplate/ui-common";
import { updateRecurring, type Recurring } from "../../api/recurring";
import { TextInput } from "../tds/TextInput";
import { useRun } from "../tds/useRun";

type Props = { row: Recurring; onClose: () => void; onDone: () => void };

export function ScheduleDialog({ row, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const run = useRun();
  const [name, setName] = useState(row.name);
  const [frequency, setFrequency] = useState<string>(row.frequency);
  const [endDate, setEndDate] = useState(row.endDate ?? "");
  const [autoPost, setAutoPost] = useState(row.autoPost);

  async function save() {
    const ok = await run(() =>
      updateRecurring(row.id, {
        name: name.trim(),
        frequency,
        endDate: endDate || null,
        autoPost,
      }),
    );
    if (ok) {
      onDone();
      onClose();
    }
  }

  return (
    <Modal isOpen onClose={onClose} title={t("accounting.recurring.edit")}>
      <div className="flex flex-col gap-3 text-sm">
        <TextInput
          label={t("accounting.recurring.name")}
          value={name}
          maxLength={120}
          onChange={setName}
        />
        <Select
          label={t("accounting.recurring.frequency")}
          value={frequency}
          options={RECURRING_FREQUENCIES.map((f) => ({
            value: f,
            label: t(`accounting.recurring.frequencies.${f}`),
          }))}
          onChange={(e) => setFrequency(e.target.value)}
        />
        <TextInput
          label={t("accounting.recurring.ends")}
          type="date"
          value={endDate}
          onChange={setEndDate}
        />
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={autoPost}
            onChange={(e) => setAutoPost(e.target.checked)}
          />
          {t("accounting.recurring.autoPost")}
        </label>
        <div>
          <Button
            variant="primary"
            disabled={!name.trim()}
            onClick={() => void save()}
          >
            {t("accounting.entries.save")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
