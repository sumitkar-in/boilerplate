import { useTranslation } from "react-i18next";
import { SearchableSelect, useAsyncData } from "@boilerplate/ui-common";
import { listParties } from "../../api/documents";

type Props = {
  value: string;
  onChange: (partyId: string) => void;
  className?: string;
};

/** A party filter with an "all parties" choice, loaded once. */
export function PartySelect({ value, onChange, className }: Props) {
  const { t } = useTranslation();
  const { data } = useAsyncData(listParties, t("accounting.loadFailed"));
  const options = [
    { value: "", label: t("accounting.receivables.allParties") },
    ...(data?.rows ?? []).map((p) => ({
      value: p.id,
      label: `${p.code} ${p.name}`,
    })),
  ];
  return (
    <SearchableSelect
      label={t("accounting.receivables.party")}
      value={value}
      options={options}
      className={className}
      searchPlaceholder={t("accounting.documents.search")}
      onValueChange={onChange}
    />
  );
}
