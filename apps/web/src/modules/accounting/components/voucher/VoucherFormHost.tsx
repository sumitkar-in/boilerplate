import { useTranslation } from "react-i18next";
import { useToast } from "@boilerplate/ui-common";
import type { Series, VoucherType } from "../../api";
import {
  createSeries,
  createVoucherType,
  updateSeries,
  updateVoucherType,
  type SeriesInput,
  type VoucherTypeInput,
} from "../../api/setup";
import { SeriesFormModal } from "./SeriesFormModal";
import { VoucherTypeFormModal } from "./VoucherTypeFormModal";

export type VoucherForm =
  | { kind: "type"; type: VoucherType | null }
  | { kind: "series"; series: Series | null; voucherTypeId?: string };

type Props = {
  form: VoucherForm;
  types: VoucherType[];
  onClose: () => void;
  onSaved: () => void;
};

/** Opens the voucher type or series form and saves it; the server's rules come back as a toast. */
export function VoucherFormHost({ form, types, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  async function run(action: () => Promise<unknown>) {
    try {
      await action();
      showToast(t("accounting.voucherTypes.saved"), "success");
      onSaved();
      return true;
    } catch (e) {
      showToast(
        e instanceof Error
          ? e.message
          : t("accounting.voucherTypes.saveFailed"),
        "error",
      );
      return false;
    }
  }

  if (form.kind === "type") {
    const type = form.type;
    return (
      <VoucherTypeFormModal
        key={type?.id ?? "new-type"}
        type={type}
        onClose={onClose}
        onSave={(input: VoucherTypeInput) =>
          run(() =>
            type ? updateVoucherType(type.id, input) : createVoucherType(input),
          )
        }
      />
    );
  }
  const series = form.series;
  return (
    <SeriesFormModal
      key={series?.id ?? "new-series"}
      series={series}
      voucherTypeId={form.voucherTypeId}
      types={types}
      onClose={onClose}
      onSave={(input: SeriesInput) =>
        run(() =>
          series ? updateSeries(series.id, input) : createSeries(input),
        )
      }
    />
  );
}
