import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  SearchableSelect,
  Switch,
  useToast,
} from "@boilerplate/ui-common";
import { saveGateway, type GatewayAccount } from "../api/payments";
import type { PaymentMode } from "../api/retail";

type Props = {
  provider: string;
  providers: string[];
  account?: GatewayAccount;
  modes: PaymentMode[];
  onProvider: (provider: string) => void;
  onSaved: () => Promise<void> | void;
};

export function GatewayForm(p: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [keyId, setKeyId] = useState(p.account?.keyId ?? "");
  const [secret, setSecret] = useState("");
  const [merchantId, setMerchant] = useState(p.account?.merchantId ?? "");
  const [modeId, setMode] = useState(p.account?.modeId ?? "");
  const [isLive, setLive] = useState(p.account?.isLive ?? false);
  const [isActive, setActive] = useState(p.account?.isActive ?? true);

  async function save() {
    try {
      await saveGateway({
        provider: p.provider,
        keyId: keyId.trim(),
        ...(secret ? { secret } : {}),
        ...(merchantId.trim() ? { merchantId: merchantId.trim() } : {}),
        modeId,
        isLive,
        isActive,
      });
      setSecret("");
      await p.onSaved();
      showToast(t("retail.settings.saved"), "success");
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("retail.failed"), "error");
    }
  }

  return (
    <div className="flex flex-col gap-3 [&_.ui-field]:mb-0">
      <SearchableSelect
        label={t("retail.pay.provider")}
        value={p.provider}
        options={p.providers.map((v) => ({ value: v, label: v }))}
        onValueChange={p.onProvider}
      />
      <Input
        label={t("retail.pay.keyId")}
        value={keyId}
        onChange={(e) => setKeyId(e.target.value)}
      />
      <Input
        type="password"
        autoComplete="new-password"
        label={t(p.account ? "retail.pay.newSecret" : "retail.pay.secret")}
        value={secret}
        onChange={(e) => setSecret(e.target.value)}
      />
      {p.provider === "payu" && (
        <Input
          label={t("retail.pay.merchantId")}
          value={merchantId}
          onChange={(e) => setMerchant(e.target.value)}
        />
      )}
      <SearchableSelect
        label={t("retail.pay.landsIn")}
        value={modeId}
        options={[
          { value: "", label: t("retail.choose") },
          ...p.modes.map((m) => ({ value: m.id, label: m.name })),
        ]}
        onValueChange={setMode}
      />
      <Switch
        checked={isLive}
        onChange={setLive}
        label={t("retail.pay.live")}
      />
      <Switch
        checked={isActive}
        onChange={setActive}
        label={t("retail.pay.active")}
      />
      <Button
        variant="primary"
        disabled={!keyId.trim() || !modeId || (!p.account && !secret)}
        onClick={() => void save()}
      >
        {t("retail.save")}
      </Button>
    </div>
  );
}
