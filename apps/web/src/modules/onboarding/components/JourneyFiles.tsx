import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData } from "@boilerplate/ui-common";
import { ONBOARDING_REVIEW_DECISIONS } from "@boilerplate/contracts";
import { employeeFiles, reviewFile } from "../api/onboarding";
import { choice, field } from "./fields";
import { FileLines } from "./FileLines";
import { FormModal, type FormSpec } from "./FormModal";
import { Section } from "./Section";

export function JourneyFiles({ employeeId }: { employeeId: string }) {
  const { t } = useTranslation();
  const [form, setForm] = useState<FormSpec | null>(null);
  const load = useCallback(() => employeeFiles(employeeId), [employeeId]);
  const { data, reload } = useAsyncData(load, t("onboarding.loadFailed"));

  return (
    <Section title={t("onboarding.mine.documents")}>
      {data?.rows.length === 0 && <p>{t("onboarding.empty")}</p>}
      <FileLines
        files={data?.rows ?? []}
        actions={(file) => (
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              setForm({
                title: file.title,
                fields: [
                  choice(
                    t,
                    "decision",
                    t("onboarding.decision"),
                    ONBOARDING_REVIEW_DECISIONS,
                    "onboarding.decisions",
                  ),
                  field("reason", t("onboarding.reason"), { maxLength: 500 }),
                ],
                submit: (body) => reviewFile(employeeId, file.id, body),
              })
            }
          >
            {t("onboarding.check")}
          </Button>
        )}
      />
      {form && (
        <FormModal
          form={form}
          onClose={() => setForm(null)}
          onDone={() => void reload()}
        />
      )}
    </Section>
  );
}
