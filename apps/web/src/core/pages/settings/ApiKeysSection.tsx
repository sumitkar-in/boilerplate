import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyRound, Trash2 } from "lucide-react";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { ApiKeyForm } from "./ApiKeyForm";
import {
  createApiKey,
  listApiKeys,
  revokeApiKey,
  type ApiKey,
  type NewApiKey,
} from "./apiKeys";
import { SettingsPanel } from "./SettingsSectionChrome";

const day = (value: string | null) =>
  value ? new Date(value).toLocaleDateString() : "-";

/** Keys other systems use to call the API. */
export function ApiKeysSection() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [fresh, setFresh] = useState("");
  const load = useCallback(() => listApiKeys(), []);
  const { data, reload } = useAsyncData(load, t("apiKeys.failed"));
  const fail = (e: unknown) =>
    showToast(e instanceof Error ? e.message : t("apiKeys.failed"), "error");

  const create = async (body: NewApiKey) => {
    try {
      setFresh((await createApiKey(body)).key);
      reload();
      return true;
    } catch (e) {
      fail(e);
      return false;
    }
  };
  const revoke = (key: ApiKey) =>
    void revokeApiKey(key.id).then(reload).catch(fail);

  return (
    <SettingsPanel title={t("apiKeys.title")} icon={<KeyRound size={20} />}>
      <p>{t("apiKeys.hint")}</p>
      {fresh && (
        <p role="status">
          {t("apiKeys.once")} <code className="break-all">{fresh}</code>
        </p>
      )}
      <ApiKeyForm onCreate={create} />
      <ul className="flex flex-col gap-2">
        {data?.map((key) => (
          <li key={key.id} className="flex items-start gap-2 text-sm">
            <div className="flex-1">
              <strong>{key.name}</strong> <code>{key.prefix}…</code>
              <div className="opacity-70">
                {t("apiKeys.detail", {
                  by: key.createdBy,
                  used: day(key.lastUsedAt),
                  expires: day(key.expiresAt),
                })}
              </div>
              <div className="opacity-70">{key.permissions.join(", ")}</div>
            </div>
            {key.revokedAt ? (
              <span>{t("apiKeys.revoked")}</span>
            ) : (
              <Button
                variant="outline"
                size="sm"
                aria-label={t("apiKeys.revoke")}
                onClick={() => revoke(key)}
              >
                <Trash2 size={14} />
              </Button>
            )}
          </li>
        ))}
      </ul>
    </SettingsPanel>
  );
}
