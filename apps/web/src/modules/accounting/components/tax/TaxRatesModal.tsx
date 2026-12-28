import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Modal, useAsyncData, useToast } from "@boilerplate/ui-common";
import {
  createTaxRate,
  listTaxRates,
  type TaxCode,
  type TaxRateInput,
} from "../../api/tax";
import { bpToPercent } from "./percent";
import { RateForm } from "./RateForm";

type Props = { code: TaxCode; canConfigure: boolean; onClose: () => void };

/** The dated rates of one tax code. New rows only; the form is hidden for roles that cannot configure. */
export function TaxRatesModal({ code, canConfigure, onClose }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const load = useCallback(() => listTaxRates(code.id), [code.id]);
  const { data, reload } = useAsyncData(load, t("accounting.loadFailed"));

  async function add(input: TaxRateInput) {
    try {
      await createTaxRate(input);
      showToast(t("accounting.tax.rateAdded"), "success");
      await reload();
      return true;
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.tax.failed"),
        "error",
      );
      return false;
    }
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("accounting.tax.ratesOf", { code: code.code })}
      maxWidth="860px"
    >
      <div className="overflow-x-auto">
        <table className="ui-table">
          <thead>
            <tr>
              <th>{t("accounting.tax.component")}</th>
              <th>{t("accounting.tax.label")}</th>
              <th>{t("accounting.tax.scope")}</th>
              <th>{t("accounting.tax.percent")}</th>
              <th>{t("accounting.tax.effectiveFrom")}</th>
              <th>{t("accounting.tax.verified")}</th>
            </tr>
          </thead>
          <tbody>
            {(data ?? []).map((r) => (
              <tr key={r.id}>
                <td>{r.component}</td>
                <td>{r.label}</td>
                <td>{t(`accounting.tax.scopes.${r.scope}`)}</td>
                <td>{bpToPercent(r.rateBp)}</td>
                <td>{r.effectiveFrom}</td>
                <td>
                  {t(
                    r.verified
                      ? "accounting.tax.yes"
                      : "accounting.tax.unverified",
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data?.length === 0 && <p>{t("accounting.tax.noRates")}</p>}
      {canConfigure && <RateForm taxCodeId={code.id} onAdd={add} />}
    </Modal>
  );
}
