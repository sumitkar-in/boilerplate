import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { MAX_QTY_SCALE } from "@boilerplate/contracts";
import { uoms, type Uom } from "../api/masters";
import { optional, text } from "../components/formValues";
import { MasterPage, type MasterSpec } from "../components/MasterPage";
import { textColumn } from "../components/masterColumns";

const SCALES = Array.from({ length: MAX_QTY_SCALE + 1 }, (_, n) => String(n));

export function UnitsPage() {
  const { t } = useTranslation();
  const spec = useMemo<MasterSpec<Uom>>(
    () => ({
      i18n: "inventory.uoms",
      resource: uoms,
      columns: [
        textColumn("code", t("inventory.code"), (r) => r.code),
        textColumn("name", t("inventory.name"), (r) => r.name),
        textColumn("uqc", t("inventory.uoms.uqc"), (r) => r.uqc ?? ""),
        textColumn("scale", t("inventory.uoms.scale"), (r) =>
          String(r.qtyScale),
        ),
      ],
      fields: () => [
        { key: "code", label: t("inventory.code"), required: true },
        { key: "name", label: t("inventory.name"), required: true },
        { key: "uqc", label: t("inventory.uoms.uqc") },
        {
          key: "qtyScale",
          label: t("inventory.uoms.scale"),
          type: "select",
          required: true,
          options: SCALES.map((s) => ({ value: s, label: s })),
        },
        { key: "isActive", label: t("inventory.active"), type: "checkbox" },
      ],
      initial: (r) => ({
        code: r?.code ?? "",
        name: r?.name ?? "",
        uqc: r?.uqc ?? "",
        qtyScale: String(r?.qtyScale ?? 0),
        isActive: String(r?.isActive ?? true),
      }),
      toBody: (v) => ({
        code: text(v, "code"),
        name: text(v, "name"),
        uqc: optional(v, "uqc"),
        qtyScale: Number(v.qtyScale),
        isActive: v.isActive === true,
      }),
    }),
    [t],
  );
  return <MasterPage spec={spec} />;
}
