import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FormModal, type FormSpec } from "../components/FormModal";
import { IssuedLetters } from "../components/IssuedLetters";
import { LetterTemplates } from "../components/LetterTemplates";
import { Section } from "../components/Section";

export function LettersPage() {
  const { t } = useTranslation();
  const [form, setForm] = useState<FormSpec | null>(null);
  const [version, setVersion] = useState(0);
  return (
    <>
      <Section title={t("onboarding.letters.templates")}>
        <LetterTemplates key={version} open={setForm} />
      </Section>
      <Section title={t("onboarding.letters.issued")}>
        <IssuedLetters key={version} />
      </Section>
      {form && (
        <FormModal
          form={form}
          onClose={() => setForm(null)}
          onDone={() => setVersion((v) => v + 1)}
        />
      )}
    </>
  );
}
