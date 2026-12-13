import { useTranslation } from "react-i18next";
import { DealFormModal as UiDealFormModal } from "@boilerplate/ui-common";
import type { BoardStage, Pipeline } from "../api";

type Props = {
  isOpen: boolean;
  pipeline: Pipeline;
  stages: BoardStage[];
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (input: Record<string, unknown>) => void;
};

/** Creates a deal in a stage of the selected pipeline; the amount is entered and sent in minor units. */
export function DealFormModal({
  isOpen,
  pipeline,
  stages,
  isSubmitting,
  onClose,
  onSubmit,
}: Props) {
  const { t } = useTranslation();
  return (
    <UiDealFormModal
      isOpen={isOpen}
      stages={stages}
      isSubmitting={isSubmitting}
      modalTitle={t("crm.deals.create")}
      titleLabel={t("crm.field.title")}
      stageLabel={t("crm.field.stage")}
      amountLabel={t("crm.field.amount")}
      cancelLabel={t("crm.cancel")}
      saveLabel={t("crm.save")}
      onClose={onClose}
      onSubmit={(values) =>
        onSubmit({
          ...values,
          pipelineId: pipeline.id,
        })
      }
    />
  );
}
