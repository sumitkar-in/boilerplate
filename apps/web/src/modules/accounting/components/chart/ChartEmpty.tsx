import { useTranslation } from "react-i18next";
import { BookOpen } from "lucide-react";
import { Button, EmptyState } from "@boilerplate/ui-common";

type Props = { canConfigure: boolean; busy: boolean; onInstall: () => void };

/** Shown on a tenant with no chart yet: roles that may configure can install the default chart. */
export function ChartEmpty({ canConfigure, busy, onInstall }: Props) {
  const { t } = useTranslation();
  return (
    <EmptyState
      className="card empty-state--spacious"
      icon={<BookOpen size={28} />}
      title={t("accounting.chart.emptyTitle")}
      description={t(
        canConfigure ? "accounting.chart.emptySubtitle" : "accounting.askAdmin",
      )}
      action={
        canConfigure ? (
          <Button variant="primary" disabled={busy} onClick={onInstall}>
            {t("accounting.chart.install")}
          </Button>
        ) : undefined
      }
    />
  );
}
