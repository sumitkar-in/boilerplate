import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { categories, type Category } from "../api/masters";
import { generated, optional, text } from "../components/formValues";
import { MasterPage, type MasterSpec } from "../components/MasterPage";
import { textColumn } from "../components/masterColumns";

/** Item groups: a tree, each knowing how many items and sub-groups it has. */
export function CategoriesPage() {
  const { t } = useTranslation();
  const { data: all, reload } = useAsyncData(
    categories.all,
    t("inventory.loadFailed"),
  );
  const spec = useMemo<MasterSpec<Category>>(() => {
    const nameOf = new Map((all ?? []).map((c) => [c.id, c.name]));
    // A group just added or renamed must show up as a parent, so the picker list reloads with each write.
    const resource = {
      ...categories,
      create: (b: object) => categories.create(b).finally(() => void reload()),
      update: (id: string, b: object) =>
        categories.update(id, b).finally(() => void reload()),
    };
    return {
      i18n: "inventory.categories",
      resource,
      csv: "categories",
      columns: [
        textColumn("code", t("inventory.code"), (r) => r.code),
        textColumn("name", t("inventory.name"), (r) => r.name),
        textColumn("parent", t("inventory.categories.parent"), (r) =>
          r.parentId ? (nameOf.get(r.parentId) ?? "") : "",
        ),
        textColumn("items", t("inventory.categories.items"), (r) =>
          String(r.itemCount ?? 0),
        ),
      ],
      fields: (row) => [
        {
          key: "code",
          label: t("inventory.code"),
          placeholder: t("inventory.generated"),
        },
        { key: "name", label: t("inventory.name"), required: true },
        {
          key: "parentId",
          label: t("inventory.categories.parent"),
          type: "select",
          options: [
            { value: "", label: t("inventory.none") },
            ...(all ?? [])
              .filter((c) => c.id !== row?.id)
              .map((c) => ({ value: c.id, label: c.name })),
          ],
        },
        {
          key: "description",
          label: t("inventory.description"),
          type: "textarea",
          maxLength: 2000,
        },
        { key: "isActive", label: t("inventory.active"), type: "checkbox" },
      ],
      initial: (r) => ({
        code: r?.code ?? "",
        name: r?.name ?? "",
        parentId: r?.parentId ?? "",
        description: r?.description ?? "",
        isActive: String(r?.isActive ?? true),
      }),
      toBody: (v) => ({
        code: generated(v, "code"),
        name: text(v, "name"),
        parentId: optional(v, "parentId"),
        description: optional(v, "description"),
        isActive: v.isActive === true,
      }),
    };
  }, [all, reload, t]);
  return <MasterPage spec={spec} />;
}
