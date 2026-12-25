import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { payCompanies, setCompanyTan, type PayCompany } from "../api/returns";

function Row({ company }: { company: PayCompany }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [tan, setTan] = useState(company.tan ?? "");

  async function save() {
    try {
      await setCompanyTan(company.id, tan.trim().toUpperCase());
      showToast(t("payroll.saved"), "success");
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("payroll.loadFailed"),
        "error",
      );
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span>
        {company.name} ({company.pan ?? t("payroll.returns.noPan")})
      </span>
      <input
        aria-label={`${t("payroll.settings.employerTan")} ${company.name}`}
        placeholder={t("payroll.settings.employerTan")}
        value={tan}
        onChange={(e) => setTan(e.target.value)}
      />
      <Button size="sm" disabled={!tan.trim()} onClick={() => void save()}>
        {t("payroll.save")}
      </Button>
    </div>
  );
}

/** The tax numbers of further companies; the main company's are in the settings above. */
export function CompanyTans() {
  const { t } = useTranslation();
  const { data } = useAsyncData(payCompanies, t("payroll.loadFailed"));
  if (!data?.length) return null;
  return (
    <div>
      <h3>{t("payroll.returns.companyNumbers")}</h3>
      {data.map((c) => (
        <Row key={c.id} company={c} />
      ))}
    </div>
  );
}
