import type { TFunction } from "i18next";
import { StatusPill, type AdvancedTableColumn } from "@boilerplate/ui-common";
import type { Asset } from "../api/assets";
import { money } from "./money";

const TONE = {
  draft: "neutral",
  active: "success",
  disposed: "warning",
} as const;

/** The register's columns: what was paid, what has been written off, what is left, and where it stands. */
export function assetColumns(
  t: TFunction,
  locale: string,
): AdvancedTableColumn<Asset>[] {
  const text = (key: string, title: string, v: (r: Asset) => string) => ({
    key,
    title,
    filterable: false,
    sortable: false,
    getValue: v,
  });
  const cash =
    (k: "costMinor" | "depreciatedMinor" | "bookValueMinor") => (r: Asset) =>
      money(r[k], r.currency, locale);
  return [
    text("assetNo", t("assets.register.assetNo"), (r) => r.assetNo),
    text("name", t("assets.name"), (r) => r.name),
    text("cost", t("assets.register.cost"), cash("costMinor")),
    text("dep", t("assets.register.depreciated"), cash("depreciatedMinor")),
    text("book", t("assets.register.bookValue"), cash("bookValueMinor")),
    {
      ...text("status", t("assets.status"), (r) => r.status),
      render: (r: Asset) => (
        <StatusPill
          label={t(`assets.register.statuses.${r.status}`)}
          tone={TONE[r.status]}
          dot={false}
        />
      ),
    },
  ];
}
