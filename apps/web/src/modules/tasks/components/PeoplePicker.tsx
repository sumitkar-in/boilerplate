import { MultiSelectList } from "@boilerplate/ui-common";
import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";

/** Choose people; searchable once there are many. */
export function PeoplePicker(
  props: Omit<ComponentProps<typeof MultiSelectList>, "searchLabel">,
) {
  const { t } = useTranslation();
  return <MultiSelectList {...props} searchLabel={t("tasks.findPeople")} />;
}
