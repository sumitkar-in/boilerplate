import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Trash2 } from "lucide-react";
import { Button, useToast } from "@boilerplate/ui-common";
import type { HrPersonalRecord } from "../api/personal";
import { PersonalFormModal, type PersonalSave } from "./PersonalFormModal";
import type { PersonalForm } from "./personalFields";

const FORMS: PersonalForm[] = ["details", "address", "relation"];

type Props = {
  record: HrPersonalRecord;
  canEdit: boolean;
  save: PersonalSave;
  remove: (id: string) => Promise<unknown>;
  onChange: () => void;
};

export function PersonalCard(props: Props) {
  const { record, canEdit, save, onChange } = props;
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [form, setForm] = useState<PersonalForm | null>(null);
  const { personal, addresses, relations } = record;

  async function remove(id: string) {
    try {
      await props.remove(id);
      onChange();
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
      {canEdit && (
        <div className="mb-2 flex flex-wrap gap-2">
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
          personal?.gender && t(`people.personal.genders.${personal.gender}`),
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
                r.isEmergencyContact && t("people.personal.isEmergencyContact"),
                r.isDependent && t("people.personal.isDependent"),
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            {canEdit && (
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
          save={save}
          form={form}
          personal={personal}
          onClose={() => setForm(null)}
          onDone={onChange}
        />
      )}
    </div>
  );
}
