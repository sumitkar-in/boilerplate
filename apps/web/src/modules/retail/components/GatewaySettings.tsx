import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { getGateway } from "../api/payments";
import { listModes } from "../api/retail";
import { GatewayForm } from "./GatewayForm";

/** The payment provider that makes payment links, and the tenant's keys with it. */
export function GatewaySettings() {
  const { t } = useTranslation();
  const failed = t("retail.failed");
  const { data, reload } = useAsyncData(getGateway, failed);
  const { data: modes } = useAsyncData(listModes, failed);
  const [picked, setPicked] = useState("");
  if (!data) return null;
  const active = data.accounts.find((a) => a.isActive);
  const provider = picked || active?.provider || data.providers[0];

  return (
    <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
      <h2 className="mb-3 text-base font-semibold">
        {t("retail.pay.gateway")}
      </h2>
      <GatewayForm
        key={provider}
        provider={provider}
        providers={data.providers}
        account={data.accounts.find((a) => a.provider === provider)}
        modes={modes ?? []}
        onProvider={setPicked}
        onSaved={reload}
      />
    </section>
  );
}
