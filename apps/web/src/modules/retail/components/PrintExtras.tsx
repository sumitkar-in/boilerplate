import { useTranslation } from "react-i18next";
import { Button, Input, Switch } from "@boilerplate/ui-common";
import type { RetailSettings } from "../api/retail";

type Props = {
  form: RetailSettings;
  set: (patch: Partial<RetailSettings>) => void;
};

/** The till receipt's logo and terms, and who signs the invoice. */
export function PrintExtras({ form, set }: Props) {
  const { t } = useTranslation();
  const pick = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => set({ signatureImage: String(reader.result) });
    reader.readAsDataURL(file);
  };
  return (
    <div className="mt-2 flex flex-col gap-2">
      <Switch
        checked={form.receiptShowLogo}
        label={t("retail.billing.receiptLogo")}
        onChange={(v) => set({ receiptShowLogo: v })}
      />
      <Input
        label={t("retail.billing.receiptTerms")}
        maxLength={500}
        value={form.receiptTerms ?? ""}
        onChange={(e) => set({ receiptTerms: e.target.value })}
      />
      <Input
        label={t("retail.billing.signatoryName")}
        maxLength={80}
        value={form.signatoryName ?? ""}
        onChange={(e) => set({ signatoryName: e.target.value })}
      />
      <label className="flex flex-col gap-1 text-sm">
        {t("retail.billing.signature")}
        <input
          type="file"
          accept="image/png,image/jpeg"
          onChange={(e) => pick(e.target.files?.[0])}
        />
      </label>
      {form.signatureImage && (
        <div className="flex items-center gap-2">
          <img
            src={form.signatureImage}
            alt={t("retail.billing.signature")}
            className="h-12 bg-white"
          />
          <Button size="sm" onClick={() => set({ signatureImage: null })}>
            {t("retail.billing.removeSignature")}
          </Button>
        </div>
      )}
    </div>
  );
}
