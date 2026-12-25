import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pencil } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  useAsyncData,
} from "@boilerplate/ui-common";
import { myDeclaration, type Declaration } from "../api/self";
import { col } from "../components/col";
import { DeclarationModal } from "../components/DeclarationModal";
import { money } from "../components/money";
import { MyProofs } from "../components/MyProofs";

type Line = Declaration["items"][number] & { label: string };

export function MyTaxPage() {
  const { t, i18n } = useTranslation();
  const { data, reload } = useAsyncData(
    () => myDeclaration(),
    t("payroll.loadFailed"),
  );
  const [open, setOpen] = useState(false);
  const amount = (minor: string | null) =>
    minor === null ? "-" : money(minor, "INR", i18n.language);
  const lines: Line[] = (data?.items ?? []).map((i) => ({
    ...i,
    label: data?.catalogue.find((c) => c.code === i.code)?.label ?? i.code,
  }));
  const columns = [
    col<Line>("label", t("payroll.self.claim"), (r) => r.label),
    col<Line>("declared", t("payroll.self.declared"), (r) =>
      amount(r.declaredMinor),
    ),
    col<Line>("approved", t("payroll.self.approved"), (r) =>
      amount(r.approvedMinor),
    ),
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("payroll.tabs.my-tax")}
    >
      <div className="ui-page-body">
        <AdvancedDataTable<Line>
          data={lines}
          columns={columns}
          rowKey={(r) => r.code}
          emptyMessage={t("payroll.self.noClaims")}
          toolbarActions={
            data && (
              <>
                <span>
                  {data.taxYear}:{" "}
                  {t(`payroll.self.statuses.${data.status ?? "none"}`)}
                </span>
                {data.status !== "verified" && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setOpen(true)}
                  >
                    <Pencil size={14} aria-hidden="true" />
                    {t("payroll.self.declare")}
                  </Button>
                )}
              </>
            )
          }
        />
        {data?.status && <MyProofs declaration={data} onChange={reload} />}
      </div>
      {open && data && (
        <DeclarationModal
          declaration={data}
          onClose={() => setOpen(false)}
          onDone={() => void reload()}
        />
      )}
    </section>
  );
}
