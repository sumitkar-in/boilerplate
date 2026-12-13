import { useTranslation } from "react-i18next";
import { Button, Card, StatusPill } from "@boilerplate/ui-common";
import type { Series, VoucherType } from "../../api";
import { SeriesPreviewCell } from "../SeriesPreviewCell";

type Props = {
  types: VoucherType[];
  series: Series[];
  canConfigure: boolean;
  onEditType: (type: VoucherType) => void;
  onEditSeries: (series: Series) => void;
};

/** One row per numbering series, grouped under its voucher type, with the next number and edit actions. */
export function VoucherTypesTable({
  types,
  series,
  canConfigure,
  onEditType,
  onEditSeries,
}: Props) {
  const { t } = useTranslation();
  const seriesOf = (id: string) => series.filter((s) => s.voucherTypeId === id);
  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="ui-table">
          <thead>
            <tr>
              <th>{t("accounting.voucherTypes.code")}</th>
              <th>{t("accounting.voucherTypes.name")}</th>
              <th>{t("accounting.voucherTypes.series")}</th>
              <th>{t("accounting.voucherTypes.nextNumber")}</th>
              {canConfigure && (
                <th aria-label={t("accounting.voucherTypes.actions")} />
              )}
            </tr>
          </thead>
          <tbody>
            {types.flatMap((type) =>
              seriesOf(type.id).map((s) => (
                <tr key={s.id}>
                  <td>
                    <strong>{type.code}</strong>
                  </td>
                  <td>{type.name}</td>
                  <td>
                    {s.code} <small>{s.prefixTemplate}</small>{" "}
                    {s.isDefault && (
                      <StatusPill
                        label={t("accounting.voucherTypes.default")}
                        tone="info"
                        dot={false}
                      />
                    )}
                  </td>
                  <td>
                    <SeriesPreviewCell seriesId={s.id} />
                  </td>
                  {canConfigure && (
                    <td>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onEditSeries(s)}
                      >
                        {t("accounting.voucherTypes.editSeries")}
                      </Button>
                      {!type.isSystem && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onEditType(type)}
                        >
                          {t("accounting.voucherTypes.editType")}
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
