import { LEAVE_UNITS_PER_DAY } from "@boilerplate/contracts";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { Button, StatCard, useAsyncData } from "@boilerplate/ui-common";
import { applyLeave, listTypes, myBalances } from "../api/leave";
import { CompOffButton } from "../components/CompOffButton";
import { FormModal } from "../components/FormModal";
import { OptionalHolidays } from "../components/OptionalHolidays";
import { RequestTable } from "../components/RequestTable";

export function MyLeavePage() {
  const { t } = useTranslation();
  const [applying, setApplying] = useState(false);
  const [version, setVersion] = useState(0);
  const failed = t("leave.loadFailed");
  const types = useAsyncData(listTypes, failed);
  const balances = useAsyncData(myBalances, failed);

  if (balances.error) return <p>{t("leave.noRecord")}</p>;

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-3">
        {balances.data?.map((b) => (
          <StatCard
            key={b.leaveTypeId}
            label={b.name}
            value={t("leave.days", { days: b.available / LEAVE_UNITS_PER_DAY })}
            delta={t("leave.balanceLine", {
              available: b.available / LEAVE_UNITS_PER_DAY,
              pending: b.pending / LEAVE_UNITS_PER_DAY,
            })}
          />
        ))}
      </div>
      <OptionalHolidays />
      <RequestTable
        key={version}
        scope="me"
        types={types.data ?? []}
        onChanged={() => void balances.reload()}
        toolbar={
          <>
            <CompOffButton onDone={() => void balances.reload()} />
            <Button
              variant="primary"
              size="sm"
              onClick={() => setApplying(true)}
            >
              <Plus size={14} aria-hidden="true" />
              {t("leave.apply")}
            </Button>
          </>
        }
      />
      {applying && (
        <FormModal
          title={t("leave.apply")}
          fields={[
            {
              key: "leaveTypeId",
              label: t("leave.type"),
              type: "select",
              required: true,
              options: [
                { value: "", label: "" },
                ...(types.data ?? []).map((x) => ({
                  value: x.id,
                  label: x.name,
                })),
              ],
            },
            {
              key: "fromDate",
              label: t("leave.from"),
              required: true,
              placeholder: "YYYY-MM-DD",
            },
            {
              key: "toDate",
              label: t("leave.to"),
              required: true,
              placeholder: "YYYY-MM-DD",
            },
            { key: "halfDay", label: t("leave.halfDay"), type: "checkbox" },
            { key: "hours", label: t("leave.hours"), type: "number" },
            { key: "reason", label: t("leave.reason"), type: "textarea" },
          ]}
          onSubmit={({ hours, ...rest }) =>
            applyLeave({ ...rest, hours: hours || undefined })
          }
          onClose={() => setApplying(false)}
          onDone={() => {
            setVersion((v) => v + 1);
            void balances.reload();
          }}
        />
      )}
    </>
  );
}
