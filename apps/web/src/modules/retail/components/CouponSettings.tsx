import { useTranslation } from "react-i18next";
import { Switch, useAsyncData, useToast } from "@boilerplate/ui-common";
import { listCoupons, setCouponActive } from "../api/billing";
import { CouponForm } from "./CouponForm";

export function CouponSettings() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { data, reload } = useAsyncData(listCoupons, t("retail.failed"));
  const run = (job: Promise<unknown>) =>
    job
      .then(reload)
      .catch((e: unknown) =>
        showToast(e instanceof Error ? e.message : t("retail.failed"), "error"),
      );
  return (
    <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
      <h2 className="mb-3 text-base font-semibold">
        {t("retail.billing.coupons")}
      </h2>
      {(data ?? []).map((c) => (
        <div key={c.id} className="flex items-center justify-between py-1">
          <span>
            {c.code} · {c.usedCount}/{c.maxUses ?? "∞"}
          </span>
          <Switch
            checked={c.isActive}
            ariaLabel={c.code}
            onChange={(v) => void run(setCouponActive(c.id, v))}
          />
        </div>
      ))}
      <CouponForm run={run} />
    </section>
  );
}
