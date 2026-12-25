import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData } from "@boilerplate/ui-common";
import { myNumberRequests, myPersonal } from "../api/onboarding";
import { FormModal, type FormSpec } from "./FormModal";
import {
  addressForm,
  numberForm,
  personalForm,
  relationForm,
} from "./myDetailForms";
import { Line, Section } from "./Section";

export function MyDetails() {
  const { t } = useTranslation();
  const [form, setForm] = useState<FormSpec | null>(null);
  const failed = t("onboarding.loadFailed");
  const personal = useAsyncData(myPersonal, failed);
  const loadNumbers = useCallback(() => myNumberRequests(), []);
  const numbers = useAsyncData(loadNumbers, failed);
  const button = (title: string, open: () => FormSpec) => (
    <Button size="sm" variant="secondary" onClick={() => setForm(open())}>
      {t(title)}
    </Button>
  );

  return (
    <Section
      title={t("onboarding.mine.details")}
      actions={
        <>
          {button("onboarding.mine.personal", () =>
            personalForm(t, personal.data?.personal ?? null),
          )}
          {button("onboarding.mine.address", () => addressForm(t))}
          {button("onboarding.mine.contact", () => relationForm(t))}
          {button("onboarding.mine.addNumber", () => numberForm(t))}
        </>
      }
    >
      <ul>
        {numbers.data?.rows.map((n) => (
          <Line
            key={n.id}
            title={`${t(`onboarding.numberKinds.${n.kind}`)} ${n.masked}`}
            detail={n.reason}
          >
            {t(`onboarding.requestStatuses.${n.status}`)}
          </Line>
        ))}
      </ul>
      {form && (
        <FormModal
          form={form}
          onClose={() => setForm(null)}
          onDone={() => {
            void personal.reload();
            void numbers.reload();
          }}
        />
      )}
    </Section>
  );
}
