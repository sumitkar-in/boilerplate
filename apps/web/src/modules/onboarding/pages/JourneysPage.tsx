import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { Button, StatusPill } from "@boilerplate/ui-common";
import {
  employees,
  listJourneys,
  listTemplates,
  startJourney,
  type Journey,
} from "../api/onboarding";
import { field, picker } from "../components/fields";
import { FormModal, type FormSpec } from "../components/FormModal";
import { PagedTable } from "../components/PagedTable";
import { useAct } from "../components/useAct";

export function JourneysPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const act = useAct();
  const [form, setForm] = useState<FormSpec | null>(null);
  const [version, setVersion] = useState(0);

  const open = () =>
    act(async () => {
      const [people, checklists] = await Promise.all([
        employees(),
        listTemplates({ limit: 500 }),
      ]);
      setForm({
        title: t("onboarding.journeys.start"),
        fields: [
          picker("employeeId", t("onboarding.employee"), people),
          picker("templateId", t("onboarding.checklist"), checklists.rows),
          field("joiningDate", t("onboarding.joiningDate"), {
            placeholder: "YYYY-MM-DD",
          }),
        ],
        submit: startJourney,
      });
    });

  return (
    <>
      <PagedTable<Journey>
        key={version}
        load={listJourneys}
        columns={() => [
          {
            key: "employee",
            title: t("onboarding.employee"),
            value: (r) => r.employeeName,
          },
          {
            key: "joining",
            title: t("onboarding.joiningDate"),
            value: (r) => r.joiningDate,
          },
          {
            key: "status",
            title: t("onboarding.status"),
            render: (r) => (
              <StatusPill
                tone={r.status === "completed" ? "success" : "neutral"}
                label={t(`onboarding.journeyStatuses.${r.status}`)}
              />
            ),
          },
          {
            key: "open",
            title: "",
            render: (r) => (
              <Button size="sm" variant="ghost" onClick={() => navigate(r.id)}>
                {t("onboarding.open")}
              </Button>
            ),
          },
        ]}
        toolbar={() => (
          <Button variant="primary" size="sm" onClick={() => void open()}>
            <Plus size={14} aria-hidden="true" />
            {t("onboarding.journeys.start")}
          </Button>
        )}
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
