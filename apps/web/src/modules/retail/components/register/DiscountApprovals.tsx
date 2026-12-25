import { useTranslation } from "react-i18next";
import {
  Button,
  MoneyDisplay,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { approveDiscount, listDiscountRequests } from "../../api/retail";

/** Discounts waiting for a manager. */
export function DiscountApprovals() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("retail.failed");
  const { data, reload } = useAsyncData(listDiscountRequests, failed);

  async function approve(id: string) {
    try {
      await approveDiscount(id);
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
    await reload();
  }

  return (
    <section className="flex max-w-md flex-col gap-2">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{t("retail.discountLimit.waiting")}</h3>
        <Button variant="ghost" size="sm" onClick={() => void reload()}>
          {t("retail.discountLimit.refresh")}
        </Button>
      </div>
      {(data ?? []).map((r) => (
        <div key={r.id} className="flex items-center justify-between gap-2">
          <span>
            {r.requestedBy}: {r.discountBp / 100}%,{" "}
            <MoneyDisplay minorUnits={r.totalMinor} currency={r.currency} />
          </span>
          <Button size="sm" onClick={() => void approve(r.id)}>
            {t("retail.discountLimit.approve")}
          </Button>
        </div>
      ))}
    </section>
  );
}
