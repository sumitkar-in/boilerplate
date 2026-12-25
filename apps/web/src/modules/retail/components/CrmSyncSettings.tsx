import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, useAsyncData, useToast } from "@boilerplate/ui-common";
import { getCrmSync, runCrmSync, saveCrmSync } from "../api/crmSync";

/** The HubSpot connection. The token is only ever written. */
export function CrmSyncSettings() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("retail.failed");
  const { data, reload } = useAsyncData(getCrmSync, failed);
  const [token, setToken] = useState("");

  const act = async (run: () => Promise<unknown>, done: string) => {
    try {
      await run();
      showToast(done, "success");
      setToken("");
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  };
  const saved = t("retail.crm.saved");
  return (
    <section aria-label={t("retail.crm.title")}>
      <h2>{t("retail.crm.title")}</h2>
      <p>{t("retail.crm.help")}</p>
      <Input
        label={t(data?.connected ? "retail.crm.newToken" : "retail.crm.token")}
        type="password"
        autoComplete="off"
        value={token}
        maxLength={500}
        onChange={(e) => setToken(e.target.value)}
      />
      <Button
        size="sm"
        variant="primary"
        disabled={token.length < 20}
        onClick={() => void act(() => saveCrmSync({ token }), saved)}
      >
        {t("retail.save")}
      </Button>
      {data?.connected && (
        <>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              void act(() => saveCrmSync({ isActive: !data.isActive }), saved)
            }
          >
            {t(data.isActive ? "retail.crm.disable" : "retail.crm.enable")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={!data.isActive}
            onClick={() => void act(runCrmSync, t("retail.crm.queued"))}
          >
            {t("retail.crm.run")}
          </Button>
          <p>
            {data.lastRunAt
              ? t("retail.crm.last", {
                  when: new Date(data.lastRunAt).toLocaleString(),
                  total: data.lastSent,
                })
              : t("retail.crm.never")}
          </p>
          {data.lastError && <p role="alert">{data.lastError}</p>}
        </>
      )}
    </section>
  );
}
