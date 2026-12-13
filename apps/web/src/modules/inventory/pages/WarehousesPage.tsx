import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { WAREHOUSE_TYPES_CHOOSABLE } from "@boilerplate/contracts";
import { useAsyncData } from "@boilerplate/ui-common";
import { warehouses, type Warehouse } from "../api/masters";
import { listBranchRefs } from "../api/stock";
import { text } from "../components/formValues";
import { MasterPage, type MasterSpec } from "../components/MasterPage";
import { textColumn } from "../components/masterColumns";

export function WarehousesPage() {
  const { t } = useTranslation();
  const { data: branches } = useAsyncData(
    listBranchRefs,
    t("inventory.loadFailed"),
  );
  const spec = useMemo<MasterSpec<Warehouse>>(() => {
    const branch = new Map((branches ?? []).map((b) => [b.id, b.name]));
    return {
      i18n: "inventory.warehouses",
      resource: warehouses,
      columns: [
        textColumn("code", t("inventory.code"), (r) => r.code),
        textColumn("name", t("inventory.name"), (r) => r.name),
        textColumn("branch", t("inventory.warehouses.branch"), (r) =>
          r.branchId ? (branch.get(r.branchId) ?? "") : "",
        ),
        textColumn("type", t("inventory.warehouses.type"), (r) =>
          t(`inventory.warehouses.types.${r.warehouseType}`),
        ),
        textColumn("city", t("inventory.warehouses.city"), (r) => r.city ?? ""),
        textColumn(
          "phone",
          t("inventory.warehouses.phone"),
          (r) => r.phone ?? "",
        ),
        textColumn("default", t("inventory.warehouses.default"), (r) =>
          r.isDefault ? t("inventory.warehouses.yes") : "",
        ),
      ],
      fields: () => [
        { key: "code", label: t("inventory.code"), required: true },
        { key: "name", label: t("inventory.name"), required: true },
        {
          key: "branchId",
          label: t("inventory.warehouses.branch"),
          type: "select",
          required: true,
          options: (branches ?? []).map((b) => ({
            value: b.id,
            label: b.name,
          })),
        },
        {
          key: "warehouseType",
          label: t("inventory.warehouses.type"),
          type: "select",
          options: WAREHOUSE_TYPES_CHOOSABLE.map((v) => ({
            value: v,
            label: t(`inventory.warehouses.types.${v}`),
          })),
        },
        {
          key: "address",
          label: t("inventory.warehouses.address"),
          type: "textarea",
          maxLength: 2000,
        },
        { key: "city", label: t("inventory.warehouses.city"), maxLength: 120 },
        {
          key: "pinCode",
          label: t("inventory.warehouses.pinCode"),
          maxLength: 16,
        },
        {
          key: "contactPerson",
          label: t("inventory.warehouses.contact"),
          maxLength: 255,
        },
        {
          key: "phone",
          label: t("inventory.warehouses.phone"),
          type: "tel",
          maxLength: 32,
        },
        {
          key: "isDefault",
          label: t("inventory.warehouses.default"),
          type: "checkbox",
        },
        { key: "isActive", label: t("inventory.active"), type: "checkbox" },
      ],
      initial: (r) => ({
        code: r?.code ?? "",
        name: r?.name ?? "",
        branchId: r?.branchId ?? "",
        warehouseType: r?.warehouseType ?? "storage",
        address: r?.address ?? "",
        city: r?.city ?? "",
        pinCode: r?.pinCode ?? "",
        contactPerson: r?.contactPerson ?? "",
        phone: r?.phone ?? "",
        isDefault: String(r?.isDefault ?? false),
        isActive: String(r?.isActive ?? true),
      }),
      toBody: (v) => ({
        code: text(v, "code"),
        name: text(v, "name"),
        branchId: text(v, "branchId"),
        warehouseType: text(v, "warehouseType") || "storage",
        address: text(v, "address") || null,
        city: text(v, "city") || null,
        pinCode: text(v, "pinCode") || null,
        contactPerson: text(v, "contactPerson") || null,
        phone: text(v, "phone") || null,
        isDefault: v.isDefault === true,
        isActive: v.isActive === true,
      }),
    };
  }, [branches, t]);
  return <MasterPage spec={spec} />;
}
