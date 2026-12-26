import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { UsersRound } from "lucide-react";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { getScimToken, issueScimToken, revokeScimToken } from "./scimToken";
import { SettingsPanel } from "./SettingsSectionChrome";

/** Connects an identity provider that adds and removes people over SCIM. */
export function ScimSection() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [fresh, setFresh] = useState("");
  const load = useCallback(() => getScimToken(), []);
  const { data, reload } = useAsyncData(load, t("scim.failed"));
  const run = (work: () => Promise<unknown>) =>
    void work()
      .then(reload)
      .catch((e: unknown) =>
        showToast(
          e instanceof Error ? e.message : t("scim.failed"),
          "error",
        ),
      );
  const token = data?.token;

  return (
    <SettingsPanel title={t("scim.title")} icon={<UsersRound size={20} />}>
      <p>{t("scim.hint")}</p>
      <p>
        {t("scim.address")}{" "}
        <code className="break-all">{`${window.location.origin}/api/v1/scim/v2`}</code>
      </p>
      {fresh && (
        <p role="status">
          {t("scim.once")} <code className="break-all">{fresh}</code>
        </p>
      )}
      {token && (
        <p className="text-sm opacity-70">
          {t("scim.detail", {
            prefix: token.prefix,
            used: token.lastUsedAt
              ? new Date(token.lastUsedAt).toLocaleString()
              : "-",
          })}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          onClick={() =>
            run(async () => setFresh((await issueScimToken()).token))
          }
        >
          {t(token ? "scim.replace" : "scim.create")}
        </Button>
        {token && (
          <Button
            variant="outline"
            onClick={() =>
              run(async () => {
                await revokeScimToken();
                setFresh("");
              })
            }
          >
            {t("scim.disconnect")}
          </Button>
        )}
      </div>
    </SettingsPanel>
  );
}
