import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { SearchableSelect, useAsyncData } from "@boilerplate/ui-common";
import type { ListResponse } from "@boilerplate/contracts";
import { apiFetch } from "../api-client";

type Person = { id: string; name: string };
const PAGE = 20;

/** Picks one employee by searching the server, so a company of any size is reachable. */
export function EmployeePicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Person | null>(null);
  const load = useCallback(
    () =>
      apiFetch<ListResponse<Person>>(
        `/employees?limit=${PAGE}&search=${encodeURIComponent(query)}`,
      ),
    [query],
  );
  const { data } = useAsyncData(load, t("employeePicker.failed"));
  const rows = data?.rows ?? [];
  const shown =
    picked && picked.id === value && !rows.some((r) => r.id === picked.id)
      ? [picked, ...rows]
      : rows;

  return (
    <SearchableSelect
      label={label}
      value={value}
      placeholder={t("employeePicker.placeholder")}
      searchPlaceholder={t("employeePicker.search")}
      emptyMessage={t("employeePicker.empty")}
      options={shown.map((p) => ({ value: p.id, label: p.name }))}
      onQueryChange={setQuery}
      onValueChange={(id) => {
        setPicked(shown.find((p) => p.id === id) ?? null);
        onChange(id);
      }}
    />
  );
}
