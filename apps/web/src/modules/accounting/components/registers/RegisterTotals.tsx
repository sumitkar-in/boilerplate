import { useTranslation } from "react-i18next";
import { MoneyDisplay } from "@boilerplate/ui-common";
import { REGISTER_AMOUNTS, type RegisterPage } from "../../api/registers";

/** Totals over every row the filters match, not only the page on screen. */
export function RegisterTotals({
  totals,
  currency,
}: {
  totals: RegisterPage["totals"];
  currency: string;
}) {
  const { t } = useTranslation();
  return (
    <dl
      className="flex flex-wrap gap-4 px-4 py-2 text-sm"
      aria-label={t("accounting.registers.totals")}
    >
      {REGISTER_AMOUNTS.map((key) => (
        <div key={key}>
          <dt className="text-[var(--muted-foreground)]">
            {t(`accounting.registers.amounts.${key}`)}
          </dt>
          <dd className="font-medium">
            <MoneyDisplay minorUnits={totals[key]} currency={currency} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
