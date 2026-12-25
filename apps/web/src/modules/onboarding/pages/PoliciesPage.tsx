import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { Button, Modal } from "@boilerplate/ui-common";
import { ONBOARDING_POLICY_KINDS } from "@boilerplate/contracts";
import {
  listAcceptances,
  listPolicies,
  publishPolicy,
  revisePolicy,
  savePolicy,
  type Acceptance,
  type Policy,
} from "../api/onboarding";
import { choice, field } from "../components/fields";
import { FormModal, type FormSpec } from "../components/FormModal";
import { PagedTable } from "../components/PagedTable";
import { useAct } from "../components/useAct";

export function PoliciesPage() {
  const { t } = useTranslation();
  const act = useAct();
  const [form, setForm] = useState<FormSpec | null>(null);
  const [shown, setShown] = useState<Policy | null>(null);
  const [version, setVersion] = useState(0);
  const changed = () => setVersion((v) => v + 1);
  const acceptances = useMemo(
    () => (shown ? listAcceptances(shown.id) : null),
    [shown],
  );

  const edit = (row?: Policy): FormSpec => ({
    title: t("onboarding.policy"),
    initial: row && { kind: row.kind, title: row.title, body: row.body },
    fields: [
      choice(
        t,
        "kind",
        t("onboarding.fields.kind"),
        ONBOARDING_POLICY_KINDS,
        "onboarding.policyKinds",
      ),
      field("title", t("onboarding.fields.name"), { required: true }),
      field("body", t("onboarding.fields.body"), {
        type: "textarea",
        required: true,
      }),
    ],
    submit: (body) => savePolicy(body, row?.id),
  });
  const button = (label: string, onClick: () => void) => (
    <Button size="sm" variant="ghost" onClick={onClick}>
      {t(label)}
    </Button>
  );

  return (
    <>
      <PagedTable<Policy>
        key={version}
        load={listPolicies}
        columns={() => [
          {
            key: "title",
            title: t("onboarding.fields.name"),
            value: (r) => `${r.title} (v${r.version})`,
          },
          {
            key: "status",
            title: t("onboarding.status"),
            value: (r) => t(`onboarding.policyStatuses.${r.status}`),
          },
          {
            key: "actions",
            title: "",
            render: (r) => (
              <div className="flex gap-1">
                {r.status === "draft" && (
                  <>
                    {button("onboarding.edit", () => setForm(edit(r)))}
                    {button(
                      "onboarding.publish",
                      () => void act(() => publishPolicy(r.id)).then(changed),
                    )}
                  </>
                )}
                {r.status === "published" &&
                  button(
                    "onboarding.revise",
                    () => void act(() => revisePolicy(r.id)).then(changed),
                  )}
                {r.status !== "draft" &&
                  button("onboarding.whoAccepted", () => setShown(r))}
              </div>
            ),
          },
        ]}
        toolbar={() => (
          <Button variant="primary" size="sm" onClick={() => setForm(edit())}>
            <Plus size={14} aria-hidden="true" />
            {t("onboarding.newPolicy")}
          </Button>
        )}
      />
      {shown && acceptances && (
        <Modal
          isOpen
          title={`${shown.title} (v${shown.version})`}
          maxWidth="720px"
          onClose={() => setShown(null)}
        >
          <PagedTable<Acceptance>
            load={acceptances}
            columns={() => [
              {
                key: "employee",
                title: t("onboarding.employee"),
                value: (r) => r.employeeName,
              },
              {
                key: "name",
                title: t("onboarding.typeName"),
                value: (r) => r.acceptedName,
              },
              {
                key: "at",
                title: t("onboarding.accepted"),
                value: (r) => new Date(r.acceptedAt).toLocaleString(),
              },
            ]}
          />
        </Modal>
      )}
      {form && (
        <FormModal form={form} onClose={() => setForm(null)} onDone={changed} />
      )}
    </>
  );
}
