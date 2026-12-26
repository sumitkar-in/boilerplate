import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { Button } from "@boilerplate/ui-common";
import {
  ONBOARDING_LETTER_FIELDS,
  ONBOARDING_LETTER_KINDS,
} from "@boilerplate/contracts";
import {
  employees,
  issueLetter,
  listLetterTemplates,
  saveLetterTemplate,
  type LetterTemplate,
} from "../api/onboarding";
import { choice, field, picker } from "./fields";
import type { FormSpec } from "./FormModal";
import { PagedTable } from "./PagedTable";
import { useAct } from "./useAct";

export function LetterTemplates({ open }: { open: (form: FormSpec) => void }) {
  const { t } = useTranslation();
  const act = useAct();

  const edit = (row?: LetterTemplate): FormSpec => ({
    title: t("onboarding.letters.template"),
    initial: row && { kind: row.kind, name: row.name, body: row.body },
    fields: [
      choice(
        t,
        "kind",
        t("onboarding.fields.kind"),
        ONBOARDING_LETTER_KINDS,
        "onboarding.letterKinds",
      ),
      field("name", t("onboarding.fields.name"), { required: true }),
      field("body", t("onboarding.fields.body"), {
        type: "textarea",
        required: true,
        placeholder: ONBOARDING_LETTER_FIELDS.map((f) => `{{${f}}}`).join(" "),
      }),
    ],
    submit: (body) => saveLetterTemplate(body, row?.id),
  });
  const issue = (row: LetterTemplate) =>
    act(async () => {
      const people = await employees();
      open({
        title: row.name,
        fields: [
          picker("employeeId", t("onboarding.employee"), people),
          ...(/\{\{\s*details/.test(row.body)
            ? [
                field("details", t("onboarding.letters.details"), {
                  type: "textarea",
                  required: true,
                }),
              ]
            : []),
        ],
        submit: (v) => issueLetter({ ...v, templateId: row.id }),
      });
    });

  return (
    <PagedTable<LetterTemplate>
      load={listLetterTemplates}
      columns={() => [
        {
          key: "name",
          title: t("onboarding.fields.name"),
          value: (r) => r.name,
        },
        {
          key: "kind",
          title: t("onboarding.fields.kind"),
          value: (r) => t(`onboarding.letterKinds.${r.kind}`),
        },
        {
          key: "actions",
          title: "",
          render: (r) => (
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => open(edit(r))}>
                {t("onboarding.edit")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void issue(r)}>
                {t("onboarding.letters.issue")}
              </Button>
            </div>
          ),
        },
      ]}
      toolbar={() => (
        <Button variant="primary" size="sm" onClick={() => open(edit())}>
          <Plus size={14} aria-hidden="true" />
          {t("onboarding.letters.newTemplate")}
        </Button>
      )}
    />
  );
}
