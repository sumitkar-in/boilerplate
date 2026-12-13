import { useTranslation } from "react-i18next";
import { CRM_ACTIVITY_TYPES } from "@boilerplate/contracts";
import { ActivityForm as UiActivityForm } from "@boilerplate/ui-common";

type Props = {
  onAdd: (input: { type: string; subject: string }) => Promise<void>;
};

/** Quick-add form for a call, meeting, email or task on the open record. */
export function ActivityForm({ onAdd }: Props) {
  const { t } = useTranslation();
  return (
    <UiActivityForm
      typeOptions={CRM_ACTIVITY_TYPES.map((v) => ({
        value: v,
        label: t(`crm.activityType.${v}`),
      }))}
      typeLabel={t("crm.field.activityType")}
      subjectLabel={t("crm.field.subject")}
      submitLabel={t("crm.addActivity")}
      onAdd={onAdd}
    />
  );
}
