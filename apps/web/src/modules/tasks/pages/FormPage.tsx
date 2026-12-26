import type { TaskFormView } from "@boilerplate/contracts";
import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { getForm, submitForm } from "../api/forms";
import { FormFill } from "../components/FormFill";
import { useAction } from "../hooks/useAction";

export function FormPage() {
  const { t } = useTranslation();
  const run = useAction();
  const { formId = "" } = useParams();
  const [form, setForm] = useState<TaskFormView | null>(null);
  useEffect(() => {
    void run(async () => setForm(await getForm(formId)));
  }, [formId, run]);

  return (
    <section className="flex flex-col gap-4">
      <Link to="/tasks/requests" className="flex items-center gap-1 text-sm">
        <ArrowLeft size={14} aria-hidden="true" /> {t("tasks.requests.title")}
      </Link>
      {form && (
        <FormFill
          key={formId}
          form={form}
          askWho={false}
          onSend={async (answers) => {
            await submitForm(formId, answers);
          }}
        />
      )}
    </section>
  );
}
