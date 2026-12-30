import { useTranslation } from "react-i18next";
import { Input, Select, useAsyncData } from "@boilerplate/ui-common";
import { allParties, allTaxCodes, type PickOption } from "../api/assets";

export type DisposalTax = { taxCodeId: string; partyId: string; hsnCode: string };

/** The GST charged on the sale of an asset, and who bought it. */
export function DisposalTaxFields(p: {
  value: DisposalTax;
  onChange: (value: DisposalTax) => void;
}) {
  const { t } = useTranslation();
  const { data: codes } = useAsyncData(allTaxCodes, t("assets.loadFailed"));
  const { data: parties } = useAsyncData(allParties, t("assets.loadFailed"));
  const options = (rows: PickOption[] | null | undefined) => [
    { value: "", label: t("assets.none") },
    ...(rows ?? []).map((r) => ({ value: r.id, label: `${r.code} ${r.name}` })),
  ];
  const set = (patch: Partial<DisposalTax>) =>
    p.onChange({ ...p.value, ...patch });
  return (
    <>
      <Select
        label={t("assets.register.taxCode")}
        helperText={t("assets.register.taxHint")}
        value={p.value.taxCodeId}
        options={options(codes)}
        onChange={(e) => set({ taxCodeId: e.target.value })}
      />
      {p.value.taxCodeId && (
        <>
          <Select
            label={t("assets.register.buyer")}
            value={p.value.partyId}
            options={options(parties)}
            onChange={(e) => set({ partyId: e.target.value })}
          />
          <Input
            label={t("assets.register.hsn")}
            value={p.value.hsnCode}
            inputMode="numeric"
            onChange={(e) => set({ hsnCode: e.target.value })}
          />
        </>
      )}
    </>
  );
}
