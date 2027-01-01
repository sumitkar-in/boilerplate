import { useTranslation } from "react-i18next";
import { Button, MoneyDisplay } from "@boilerplate/ui-common";
import { linkAction, type PaymentLink } from "../api/payments";

type Props = {
  link: PaymentLink;
  currency: string;
  busy: boolean;
  run: (job: () => Promise<unknown>) => Promise<void>;
};

export function PaymentLinkRow({ link, currency, busy, run }: Props) {
  const { t } = useTranslation();
  const waiting = ["pending", "paid", "unknown"].includes(link.status);
  return (
    <div className="flex flex-col gap-1 border-t border-[var(--border)] pt-2 text-sm">
      <div className="flex justify-between gap-2">
        <span>{t(`retail.pay.states.${link.status}`)}</span>
        <MoneyDisplay minorUnits={link.amountMinor} currency={currency} />
      </div>
      {link.url && link.status === "pending" && (
        <a
          className="break-all underline"
          href={link.url}
          target="_blank"
          rel="noreferrer"
        >
          {link.url}
        </a>
      )}
      {link.failure && <p>{link.failure}</p>}
      <div className="flex max-md:flex-wrap gap-2">
        {waiting && (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void run(() => linkAction(link.id, "check"))}
          >
            {t("retail.pay.check")}
          </Button>
        )}
        {(link.status === "unknown" || link.status === "creating") && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => void run(() => linkAction(link.id, "dismiss"))}
          >
            {t("retail.pay.dismiss")}
          </Button>
        )}
      </div>
    </div>
  );
}
