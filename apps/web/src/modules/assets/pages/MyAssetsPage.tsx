import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  Button,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { acknowledgeAsset, getMyAssets, type MyAsset } from "../api/mine";

/** Assets the signed-in employee holds, to confirm each one was received. */
export function MyAssetsPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const load = useCallback(() => getMyAssets(), []);
  const { data, reload } = useAsyncData(load, t("assets.loadFailed"));

  async function acknowledge(id: string) {
    try {
      await acknowledgeAsset(id);
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("assets.loadFailed"),
        "error",
      );
    }
  }

  const text = (key: string, value: (a: MyAsset) => string) => ({
    key,
    title: t(`assets.mine.${key}`),
    filterable: false,
    sortable: false,
    getValue: value,
  });

  return (
    <AdvancedDataTable<MyAsset>
      data={data ?? []}
      rowKey={(a) => a.id}
      emptyMessage={t("assets.mine.empty")}
      columns={[
        text("name", (a) => a.name),
        text("serial", (a) => a.serialNumber ?? ""),
        text("received", (a) => a.receivedAt?.slice(0, 10) ?? ""),
        {
          ...text("status", (a) => a.acknowledgedAt?.slice(0, 10) ?? ""),
          render: (a: MyAsset) =>
            a.acknowledgedAt ? (
              a.acknowledgedAt.slice(0, 10)
            ) : (
              <Button size="sm" onClick={() => void acknowledge(a.id)}>
                {t("assets.mine.acknowledge")}
              </Button>
            ),
        },
      ]}
    />
  );
}
