import { useCallback, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Trash2, Webhook as WebhookIcon } from "lucide-react";
import { WEBHOOK_EVENTS } from "@boilerplate/contracts";
import {
  Button,
  Checkbox,
  Input,
  Switch,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { SettingsPanel } from "./SettingsSectionChrome";
import { WebhookDeliveries } from "./WebhookDeliveries";
import {
  createWebhook,
  listWebhooks,
  removeWebhook,
  setWebhookEnabled,
} from "./webhooks";

/** Where this company's events are sent. */
export function WebhooksSection() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<string[]>([]);
  const [secret, setSecret] = useState("");
  const [open, setOpen] = useState("");
  const load = useCallback(() => listWebhooks(), []);
  const { data, reload } = useAsyncData(load, t("webhooks.failed"));
  const run = (work: () => Promise<unknown>) =>
    void work()
      .then(reload)
      .catch((e: unknown) =>
        showToast(
          e instanceof Error ? e.message : t("webhooks.failed"),
          "error",
        ),
      );
  const add = (event: FormEvent) => {
    event.preventDefault();
    run(async () => {
      setSecret((await createWebhook({ url, events })).secret);
      setUrl("");
      setEvents([]);
    });
  };

  return (
    <SettingsPanel title={t("webhooks.title")} icon={<WebhookIcon size={20} />}>
      <p>{t("webhooks.hint")}</p>
      {secret && (
        <p role="status">
          {t("webhooks.once")} <code className="break-all">{secret}</code>
        </p>
      )}
      <form onSubmit={add}>
        <Input
          type="url"
          label={t("webhooks.url")}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <div className="feature-grid">
          {WEBHOOK_EVENTS.map((name) => (
            <Checkbox
              key={name}
              label={name}
              className="feature-checkbox"
              checked={events.includes(name)}
              onChange={() =>
                setEvents((now) =>
                  now.includes(name)
                    ? now.filter((x) => x !== name)
                    : [...now, name],
                )
              }
            />
          ))}
        </div>
        <Button
          variant="primary"
          type="submit"
          disabled={!url || events.length === 0}
        >
          {t("webhooks.add")}
        </Button>
      </form>
      <ul className="flex flex-col gap-3">
        {data?.map((hook) => (
          <li key={hook.id} className="text-sm">
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <strong className="break-all">{hook.url}</strong>
                <div className="opacity-70">{hook.events.join(", ")}</div>
              </div>
              <Switch
                checked={hook.enabled}
                label={t("webhooks.enabled")}
                onChange={(on) => run(() => setWebhookEnabled(hook.id, on))}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => setOpen(open === hook.id ? "" : hook.id)}
              >
                {t("webhooks.deliveries")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                aria-label={t("webhooks.remove")}
                onClick={() => run(() => removeWebhook(hook.id))}
              >
                <Trash2 size={14} />
              </Button>
            </div>
            {open === hook.id && <WebhookDeliveries webhookId={hook.id} />}
          </li>
        ))}
      </ul>
    </SettingsPanel>
  );
}
