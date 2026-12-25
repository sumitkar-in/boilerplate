import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Eye } from "lucide-react";
import { Button } from "@boilerplate/ui-common";
import { ONBOARDING_REVIEW_DECISIONS } from "@boilerplate/contracts";
import {
  decideNumber,
  listNumberRequests,
  revealNumber,
  type NumberRequest,
} from "../api/onboarding";
import { choice, field } from "../components/fields";
import { FormModal, type FormSpec } from "../components/FormModal";
import { PagedTable } from "../components/PagedTable";
import { useAct } from "../components/useAct";

export function ReviewsPage() {
  const { t } = useTranslation();
  const act = useAct();
  const [form, setForm] = useState<FormSpec | null>(null);
  const [full, setFull] = useState<Record<string, string>>({});
  const [version, setVersion] = useState(0);

  const reveal = (id: string) =>
    act(async () => {
      const { value } = await revealNumber(id);
      setFull((current) => ({ ...current, [id]: value }));
    });
  const decide = (row: NumberRequest): FormSpec => ({
    title: `${row.employeeName} · ${t(`onboarding.numberKinds.${row.kind}`)}`,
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
    submit: (body) => decideNumber(row.id, body),
  });

  return (
    <>
      <PagedTable<NumberRequest>
        key={version}
        load={listNumberRequests}
        columns={() => [
          {
            key: "employee",
            title: t("onboarding.employee"),
            value: (r) => r.employeeName,
          },
          {
            key: "kind",
            title: t("onboarding.fields.numberKind"),
            value: (r) => t(`onboarding.numberKinds.${r.kind}`),
          },
          {
            key: "value",
            title: t("onboarding.fields.number"),
            render: (r) => (
              <span className="flex items-center gap-2">
                {full[r.id] ?? r.masked}
                {!full[r.id] && (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t("onboarding.reveal")}
                    onClick={() => void reveal(r.id)}
                  >
                    <Eye size={14} aria-hidden="true" />
                  </Button>
                )}
              </span>
            ),
          },
          {
            key: "actions",
            title: "",
            render: (r) => (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setForm(decide(r))}
              >
                {t("onboarding.check")}
              </Button>
            ),
          },
        ]}
      />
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
