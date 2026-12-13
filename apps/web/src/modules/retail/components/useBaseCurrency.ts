import { useAsyncData } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

const load = () =>
  apiFetch<{ baseCurrency: string | null }>("/accounting/settings");

/** The books' base currency, for money fields. Until it is known (or when none is set) amounts show in INR. */
export function useBaseCurrency(): string {
  const { data } = useAsyncData(load);
  return data?.baseCurrency ?? "INR";
}
