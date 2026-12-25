import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData } from "@boilerplate/ui-common";
import { acceptLetter, myLetterPdf, myLetters } from "../api/onboarding";
import { saveBlob } from "./download";
import { field } from "./fields";
import { FormModal, type FormSpec } from "./FormModal";
import { Line, Section } from "./Section";
import { useAct } from "./useAct";

export function MyLetters({ onChanged }: { onChanged: () => void }) {
  const { t } = useTranslation();
  const act = useAct();
  const [form, setForm] = useState<FormSpec | null>(null);
  const load = useCallback(() => myLetters(), []);
  const { data, reload } = useAsyncData(load, t("onboarding.loadFailed"));

  return (
    <Section title={t("onboarding.mine.letters")}>
      <ul>
        {data?.rows.map((l) => (
          <Line
            key={l.id}
            title={l.title}
            detail={t(`onboarding.letterStatuses.${l.status}`)}
          >
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                void act(() =>
                  saveBlob(() => myLetterPdf(l.id), `${l.kind}-letter.pdf`),
                )
              }
            >
              {t("onboarding.download")}
            </Button>
            {l.status === "issued" && (
              <Button
                size="sm"
                variant="primary"
                onClick={() =>
                  setForm({
                    title: t("onboarding.accept"),
                    fields: [
                      field("body", l.title, {
                        type: "textarea",
                        disabled: true,
                      }),
                      field("name", t("onboarding.typeName"), {
                        required: true,
                      }),
                    ],
                    initial: { body: l.body },
                    submit: ({ name }) => acceptLetter(l.id, { name }),
                  })
                }
              >
                {t("onboarding.accept")}
              </Button>
            )}
          </Line>
        ))}
      </ul>
      {form && (
        <FormModal
          form={form}
          onClose={() => setForm(null)}
          onDone={() => {
            void reload();
            onChanged();
          }}
        />
      )}
    </Section>
  );
}
