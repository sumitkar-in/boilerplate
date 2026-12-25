import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData, useTenant } from "@boilerplate/ui-common";
import {
  acceptPolicy,
  myAssets,
  myPolicies,
  receiveAsset,
} from "../api/onboarding";
import { field } from "./fields";
import { FormModal, type FormSpec } from "./FormModal";
import { Line, Section } from "./Section";

/** Policies to read and accept, and equipment to confirm receiving. */
export function MyAcceptances() {
  const { t } = useTranslation();
  const [form, setForm] = useState<FormSpec | null>(null);
  const failed = t("onboarding.loadFailed");
  const policies = useAsyncData(myPolicies, failed);
  const assets = useAsyncData(myAssets, failed);
  const { enabledFeatureKeys } = useTenant();
  const name = field("name", t("onboarding.typeName"), { required: true });
  const accept = (title: string, open: () => FormSpec) => (
    <Button size="sm" variant="primary" onClick={() => setForm(open())}>
      {t(title)}
    </Button>
  );

  return (
    <>
      <Section title={t("onboarding.mine.policies")}>
        <ul>
          {policies.data?.rows.map((p) => (
            <Line key={p.id} title={p.title} detail={`v${p.version}`}>
              {p.acceptedAt
                ? t("onboarding.accepted")
                : accept("onboarding.readAccept", () => ({
                    title: p.title,
                    fields: [
                      field("body", p.title, {
                        type: "textarea",
                        disabled: true,
                      }),
                      name,
                    ],
                    initial: { body: p.body },
                    submit: (v) => acceptPolicy(p.id, { name: v.name }),
                  }))}
            </Line>
          ))}
        </ul>
      </Section>
      {enabledFeatureKeys.has("assets") && (
        <Section title={t("onboarding.mine.assets")}>
          {assets.data?.rows.length === 0 && <p>{t("onboarding.empty")}</p>}
          <ul>
            {assets.data?.rows.map((a) => (
              <Line key={a.id} title={a.name}>
                {a.acceptedAt
                  ? t("onboarding.received")
                  : accept("onboarding.confirmReceipt", () => ({
                      title: a.name,
                      fields: [name],
                      submit: (v) => receiveAsset(a.id, v),
                    }))}
              </Line>
            ))}
          </ul>
        </Section>
      )}
      {form && (
        <FormModal
          form={form}
          onClose={() => setForm(null)}
          onDone={() => {
            void policies.reload();
            void assets.reload();
          }}
        />
      )}
    </>
  );
}
