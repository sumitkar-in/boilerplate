import { Button, EmptyState } from "@boilerplate/ui-common";
import { useTranslation } from "react-i18next";

export function NoProject({ onCreate }: { onCreate: () => void }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={t("tasks.project.none")}
      description={t("tasks.project.noneHint")}
      action={
        <Button variant="primary" size="sm" onClick={onCreate}>
          {t("tasks.project.new")}
        </Button>
      }
    />
  );
}
