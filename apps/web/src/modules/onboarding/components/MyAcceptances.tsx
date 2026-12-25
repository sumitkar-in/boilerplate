import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Button, Modal, useAsyncData, useTenant } from "@boilerplate/ui-common";
import { acceptPolicy, myPolicies } from "../api/onboarding";
import { field } from "./fields";
import { FormModal, type FormSpec } from "./FormModal";
import { Line, Section } from "./Section";

/** Policies to read and accept, and where to confirm equipment. */
export function MyAcceptances() {
  const { t } = useTranslation();
  const [form, setForm] = useState<FormSpec | null>(null);
  const [reading, setReading] = useState<{
    title: string;
    body: string;
  } | null>(null);
  const failed = t("onboarding.loadFailed");
  const policies = useAsyncData(myPolicies, failed);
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
              {p.acceptedAt ? (
                <span className="flex items-center gap-2">
                  {t("onboarding.accepted")}
                  {/* An accepted text stays readable. */}
                  <Button size="sm" onClick={() => setReading(p)}>
                    {t("ess.read")}
                  </Button>
                </span>
              ) : (
                accept("onboarding.readAccept", () => ({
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
                  }))
              )}
            </Line>
          ))}
        </ul>
      </Section>
      {reading && (
        <Modal isOpen title={reading.title} onClose={() => setReading(null)}>
          <p className="whitespace-pre-wrap">{reading.body}</p>
        </Modal>
      )}
      {/* Receipt is confirmed per hand-over in the Assets module. */}
      {enabledFeatureKeys.has("assets") && (
        <Section title={t("onboarding.mine.assets")}>
          <Link className="underline" to="/assets/mine">
            {t("onboarding.confirmReceipt")}
          </Link>
        </Section>
      )}
      {form && (
        <FormModal
          form={form}
          onClose={() => setForm(null)}
          onDone={() => {
            void policies.reload();
          }}
        />
      )}
    </>
  );
}
