import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Trash2 } from "lucide-react";
import {
  Button,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { getPersonal, removeRelation } from "../api/personal";
import { PersonalFormModal } from "./PersonalFormModal";
import type { PersonalForm } from "./personalFields";

const FORMS: PersonalForm[] = ["details", "address", "relation"];

/** Hidden when the caller may not read personal data. */
export function PersonalSection({ employeeId }: { employeeId: string }) {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const [form, setForm] = useState<PersonalForm | null>(null);
  const load = useCallback(() => getPersonal(employeeId), [employeeId]);
  const { data, reload } = useAsyncData(load, t("people.loadFailed"));
  if (!data) return null;
  const { personal, addresses, relations } = data;

  async function remove(id: string) {
    try {
      await removeRelation(employeeId, id);
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("people.loadFailed"),
        "error",
      );
    }
  }

  return (
    <div className="mb-4">
      <h3>{t("people.personal.title")}</h3>
      {canConfigure && (
        <div className="mb-2 flex gap-2">
          {FORMS.map((name) => (
            <Button key={name} size="sm" onClick={() => setForm(name)}>
              {t(`people.personal.forms.${name}`)}
            </Button>
          ))}
        </div>
      )}
      <p>
        {[
          personal?.dateOfBirth,
          personal?.gender &&
            t(`people.personal.genders.${personal.gender}`),
          personal?.maritalStatus &&
            t(`people.personal.maritalStatuses.${personal.maritalStatus}`),
          personal?.personalEmail,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {addresses.map((a) => (
        <p key={a.kind}>
          <strong>{t(`people.personal.addressKinds.${a.kind}`)}: </strong>
          {[a.line1, a.line2, a.city, a.state, a.postalCode, a.country]
            .filter(Boolean)
            .join(", ")}
        </p>
      ))}
      <ul>
        {relations.map((r) => (
          <li key={r.id} className="flex items-center gap-2">
            <span>
              {[
                r.name,
                t(`people.personal.relationships.${r.relationship}`),
                r.phone,
                r.isEmergencyContact &&
                  t("people.personal.isEmergencyContact"),
                r.isDependent && t("people.personal.isDependent"),
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            {canConfigure && (
              <Button
                size="sm"
                variant="ghost"
                aria-label={t("people.personal.remove")}
                onClick={() => void remove(r.id)}
              >
                <Trash2 size={14} aria-hidden="true" />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {form && (
        <PersonalFormModal
          employeeId={employeeId}
          form={form}
          personal={personal}
          onClose={() => setForm(null)}
          onDone={() => void reload()}
        />
      )}
    </div>
  );
}
