import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CASH_FLOW_CLASSES, type CashFlowClass } from "@boilerplate/contracts";
import { Button, Card, Select, useToast } from "@boilerplate/ui-common";
import { listCashFlowClasses, setCashFlowClass } from "../../api/statements";
import { useLoad } from "../../hooks";

type Props = { canEdit: boolean; onChanged: () => void };

/** Which section each balance sheet group counts in; an unset group follows its parent. */
export function CashFlowClassesCard({ canEdit, onChanged }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const { data, reload } = useLoad(listCashFlowClasses);

  async function save(groupId: string, value: string) {
    try {
      await setCashFlowClass(groupId, (value || null) as CashFlowClass | null);
      await reload();
      onChanged();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
    }
  }

  return (
    <Card title={t("accounting.statements.classesTitle")}>
      <Button size="sm" variant="ghost" onClick={() => setOpen(!open)}>
        {t(
          open
            ? "accounting.statements.hideGroups"
            : "accounting.statements.showGroups",
        )}
      </Button>
      {open && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data?.map((g) => (
            <Select
              key={g.groupId}
              label={g.name}
              value={g.cashFlowClass ?? ""}
              disabled={!canEdit}
              options={[
                {
                  value: "",
                  label: t("accounting.statements.inherited", {
                    value: t(`accounting.statements.classes.${g.effective}`),
                  }),
                },
                ...CASH_FLOW_CLASSES.map((c) => ({
                  value: c,
                  label: t(`accounting.statements.classes.${c}`),
                })),
              ]}
              onChange={(e) => void save(g.groupId, e.target.value)}
            />
          ))}
        </div>
      )}
    </Card>
  );
}
