import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Card } from "@boilerplate/ui-common";
import { formatMoney } from "@boilerplate/contracts";
import type { PendingItem } from "../../api/approvals";
import { ActivityPanel } from "../ActivityPanel";

type Props = {
  item: PendingItem;
  onDecide: (decision: "approve" | "reject") => void;
};

export function PendingCard({ item, onDecide }: Props) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const title = [
    t(`accounting.approvals.types.${item.type}`),
    item.kind.replace(/_/g, " "),
    item.date,
    item.totalMinor &&
      item.currency &&
      formatMoney(item.totalMinor, item.currency, i18n.language),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Card title={title}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {item.canDecide ? (
          <>
            <Button size="sm" onClick={() => onDecide("approve")}>
              {t("accounting.approvals.approve")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onDecide("reject")}
            >
              {t("accounting.approvals.reject")}
            </Button>
          </>
        ) : (
          <span>
            {t(
              item.mine
                ? "accounting.approvals.mine"
                : "accounting.approvals.others",
            )}
          </span>
        )}
        {item.type === "voucher-draft" && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setOpen((v) => !v)}
          >
            {t("accounting.approvals.history")}
          </Button>
        )}
      </div>
      {open && (
        <>
          <ul className="text-sm">
            {item.history.map((h) => (
              <li key={`${h.action}:${h.createdAt}`}>
                {new Date(h.createdAt).toLocaleString(i18n.language)} ·{" "}
                {h.action}
                {h.note ? ` · ${h.note}` : ""}
              </li>
            ))}
          </ul>
          <ActivityPanel subjectType="voucher-draft" subjectId={item.id} />
        </>
      )}
    </Card>
  );
}
