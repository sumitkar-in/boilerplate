import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Trash2 } from "lucide-react";
import {
  Button,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  listHolidays,
  listTypes,
  removeHoliday,
  seedTypes,
} from "../api/leave";
import { HolidayQuotaButton } from "../components/HolidayQuotaButton";
import { SetupForm, type SetupFormKind } from "../components/SetupForm";

const FORMS: SetupFormKind[] = [
  "addType",
  "addPolicy",
  "addHoliday",
  "allocate",
  "encash",
];

export function SetupPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const [form, setForm] = useState<SetupFormKind | null>(null);
  const failed = t("leave.loadFailed");
  const types = useAsyncData(listTypes, failed);
  const holidays = useAsyncData(listHolidays, failed);

  async function seed() {
    try {
      await seedTypes();
      await types.reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  async function remove(id: string) {
    try {
      await removeHoliday(id);
      await holidays.reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  return (
    <>
      {canConfigure && (
        <div className="mb-3 flex max-md:flex-wrap gap-2">
          <Button size="sm" variant="ghost" onClick={() => void seed()}>
            {t("leave.setup.seed")}
          </Button>
          <HolidayQuotaButton />
          {FORMS.map((kind) => (
            <Button key={kind} size="sm" onClick={() => setForm(kind)}>
              {t(`leave.setup.${kind}`)}
            </Button>
          ))}
        </div>
      )}
      <h3>{t("leave.setup.types")}</h3>
      <ul>
        {types.data?.map((x) => (
          <li key={x.id}>
            {x.name} · {t(`leave.setup.${x.isPaid ? "paid" : "unpaid"}`)}
          </li>
        ))}
      </ul>
      <h3>{t("leave.setup.holidays")}</h3>
      <ul>
        {holidays.data?.map((h) => (
          <li key={h.id} className="flex items-center gap-2">
            <span>
              {h.holidayDate} · {h.name}
              {h.isOptional && ` · ${t("leave.setup.isOptional")}`}
            </span>
            {canConfigure && (
              <Button
                size="sm"
                variant="ghost"
                aria-label={t("leave.setup.remove")}
                onClick={() => void remove(h.id)}
              >
                <Trash2 size={14} aria-hidden="true" />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {form && (
        <SetupForm
          kind={form}
          types={types.data ?? []}
          onClose={() => setForm(null)}
          onDone={() => {
            void types.reload();
            void holidays.reload();
          }}
        />
      )}
    </>
  );
}
