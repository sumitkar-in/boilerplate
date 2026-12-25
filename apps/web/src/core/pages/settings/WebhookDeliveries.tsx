import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { RotateCw } from "lucide-react";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { listDeliveries, resendDelivery } from "./webhooks";

/** The latest deliveries of one webhook, each of which can be sent again. */
export function WebhookDeliveries({ webhookId }: { webhookId: string }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const load = useCallback(() => listDeliveries(webhookId), [webhookId]);
  const { data, reload } = useAsyncData(load, t("webhooks.failed"));
  const resend = (id: string) =>
    void resendDelivery(id)
      .then(reload)
      .catch((e: unknown) =>
        showToast(
          e instanceof Error ? e.message : t("webhooks.failed"),
          "error",
        ),
      );

  if (data && data.length === 0) return <p>{t("webhooks.noDeliveries")}</p>;
  return (
    <ul className="ml-4 flex flex-col gap-1">
      {data?.map((d) => (
        <li key={d.id} className="flex items-center gap-2">
          <span className="flex-1">
            {new Date(d.createdAt).toLocaleString()} · {d.eventType} ·{" "}
            {t(`webhooks.status.${d.status}`)} ({d.attempts})
            {d.lastError && <span className="opacity-70"> {d.lastError}</span>}
          </span>
          <Button
            variant="outline"
            size="sm"
            aria-label={t("webhooks.resend")}
            onClick={() => resend(d.id)}
          >
            <RotateCw size={14} />
          </Button>
        </li>
      ))}
    </ul>
  );
}
