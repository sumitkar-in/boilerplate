import { useTranslation } from "react-i18next";
import { Checkbox, Input } from "@boilerplate/ui-common";
import type { CompanyDraft } from "./companyApi";
import type { FieldsProps } from "./fieldTypes";

type Flag =
  | "cinApplicable"
  | "tdsApplicable"
  | "udyamRegistered"
  | "startupIndiaRegistered"
  | "gstRegistered";
type Num =
  | "cinNumber"
  | "tdsNumber"
  | "udyamNumber"
  | "startupIndiaNumber"
  | "gstNumber";

/** A yes/no switch with the number it unlocks; the number shows only while the switch is on. */
const PAIRS: Array<{ flag: Flag; num: Num; max: number }> = [
  { flag: "cinApplicable", num: "cinNumber", max: 21 },
  { flag: "tdsApplicable", num: "tdsNumber", max: 10 },
  { flag: "udyamRegistered", num: "udyamNumber", max: 24 },
  { flag: "startupIndiaRegistered", num: "startupIndiaNumber", max: 32 },
  { flag: "gstRegistered", num: "gstNumber", max: 15 },
];

export function RegistrationFields({ draft, set, disabled }: FieldsProps) {
  const { t } = useTranslation();
  const label = (k: string) => t(`tenantSettings.company.${k}`);
  const upper =
    (key: keyof CompanyDraft) => (e: { target: { value: string } }) =>
      set(key, e.target.value.toUpperCase() as never);
  return (
    <div className="tenant-settings-form-grid">
      <Input
        label={label("panNumber")}
        value={draft.panNumber}
        maxLength={10}
        disabled={disabled}
        onChange={upper("panNumber")}
      />
      {PAIRS.map(({ flag, num, max }) => (
        <div key={flag}>
          <Checkbox
            label={label(flag)}
            checked={draft[flag]}
            disabled={disabled}
            onChange={(e) => set(flag, e.target.checked)}
          />
          {draft[flag] && (
            <Input
              label={label(num)}
              value={draft[num]}
              maxLength={max}
              disabled={disabled}
              onChange={upper(num)}
            />
          )}
        </div>
      ))}
      {draft.gstRegistered && (
        <Input
          label={label("gstRegistrationDate")}
          type="date"
          value={draft.gstRegistrationDate}
          disabled={disabled}
          onChange={(e) => set("gstRegistrationDate", e.target.value)}
        />
      )}
    </div>
  );
}
