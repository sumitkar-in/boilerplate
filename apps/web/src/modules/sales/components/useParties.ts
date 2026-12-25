import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { customerRefs, vendorRefs } from "../../retail";

/** Customers for what we sell, suppliers for a purchase order. */
export function useParties(buying: boolean) {
  const { t } = useTranslation();
  const { data } = useAsyncData(
    buying ? vendorRefs : customerRefs,
    t("sales.failed"),
  );
  return data ?? [];
}
