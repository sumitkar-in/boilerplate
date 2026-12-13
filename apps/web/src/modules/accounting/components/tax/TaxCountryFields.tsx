import { useTranslation } from "react-i18next";
import {
  Input,
  SearchableSelect,
  Select,
  useAsyncData,
} from "@boilerplate/ui-common";
import { getTaxCountries } from "../../api/tax";
import { useRegions } from "./useRegions";

type Props = {
  country: string;
  onCountry: (country: string) => void;
  jurisdiction: string;
  onJurisdiction: (code: string) => void;
  disabled: boolean;
};

const UNSET = "";

/** Country, then that country's states with their codes. A country with no list falls back to a free-text code. */
export function TaxCountryFields({
  country,
  onCountry,
  jurisdiction,
  onJurisdiction,
  disabled,
}: Props) {
  const { t } = useTranslation();
  const { data: countries } = useAsyncData(
    getTaxCountries,
    t("accounting.loadFailed"),
  );
  const regions = useRegions(country || null);
  return (
    <>
      <Select
        label={t("accounting.tax.country")}
        value={country}
        disabled={disabled}
        options={[
          { value: UNSET, label: t("accounting.tax.notChosen") },
          ...(countries ?? []).map((c) => ({ value: c.code, label: c.name })),
        ]}
        onChange={(e) => onCountry(e.target.value)}
      />
      {regions.options.length > 0 ? (
        <SearchableSelect
          label={t("accounting.tax.jurisdiction")}
          value={jurisdiction}
          options={regions.options}
          disabled={disabled}
          placeholder={t("accounting.tax.selectState")}
          searchPlaceholder={t("accounting.documents.search")}
          onValueChange={onJurisdiction}
        />
      ) : (
        <Input
          label={t("accounting.tax.jurisdiction")}
          value={jurisdiction}
          disabled={disabled}
          onChange={(e) => onJurisdiction(e.target.value)}
          maxLength={32}
        />
      )}
    </>
  );
}
