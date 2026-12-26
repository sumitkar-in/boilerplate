import type { TaskFormView } from "@boilerplate/contracts";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useParams } from "react-router-dom";
import { getPublicForm, submitPublicForm } from "../api/forms";
import { FormFill } from "../components/FormFill";
import "../../../core/pages/auth.css";

/** A request form reached by its secret link, with no sign-in. */
export function PublicFormPage() {
  const { t } = useTranslation();
  const { tenant = "" } = useParams();
  const token = useLocation().hash.slice(1);
  const [form, setForm] = useState<TaskFormView | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    getPublicForm(tenant, token).then(setForm, () => setMissing(true));
  }, [tenant, token]);

  return (
    <main className="auth-page">
      <div className="auth-card">
        {missing && <p role="alert">{t("tasks.forms.unavailable")}</p>}
        {form && (
          <FormFill
            form={form}
            askWho
            onSend={async (answers) => {
              await submitPublicForm(tenant, token, answers);
            }}
          />
        )}
      </div>
    </main>
  );
}
