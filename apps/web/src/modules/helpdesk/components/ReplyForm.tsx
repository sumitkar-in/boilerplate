import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input } from "@boilerplate/ui-common";

export function ReplyForm({
  staff,
  send,
}: {
  staff: boolean;
  send: (body: object) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);

  async function submit() {
    const reply = { body: body.trim(), ...(staff ? { internal } : {}) };
    if (await send(reply)) setBody("");
  }

  return (
    <div className="mt-3 flex flex-wrap items-end gap-3">
      <Input
        label={t("helpdesk.reply")}
        maxLength={4000}
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      {staff && (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={internal}
            onChange={(e) => setInternal(e.target.checked)}
          />
          {t("helpdesk.internal")}
        </label>
      )}
      <Button
        variant="primary"
        disabled={!body.trim()}
        onClick={() => void submit()}
      >
        {t("helpdesk.send")}
      </Button>
    </div>
  );
}
