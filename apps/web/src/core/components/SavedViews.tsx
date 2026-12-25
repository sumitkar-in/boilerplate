import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  buildQueryString,
  SavedViewsMenu,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { apiFetch } from "../api-client";

type View = { id: string; name: string; state: object; mine: boolean };

type Props = {
  /** Which list the views belong to, for example `accounting.drafts`. */
  viewKey: string;
  current: object;
  onApply: (state: object) => void;
};

/** The signed-in person's saved views of one list. Loading and storing them is bound here. */
export function SavedViews({ viewKey, current, onApply }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const load = useCallback(
    () => apiFetch<View[]>(`/saved-views${buildQueryString({ viewKey })}`),
    [viewKey],
  );
  const { data, reload } = useAsyncData(load, t("common.savedViews.failed"));

  async function run(work: () => Promise<unknown>) {
    try {
      await work();
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("common.savedViews.failed"),
        "error",
      );
    }
  }

  return (
    <SavedViewsMenu
      views={data ?? []}
      labels={{
        pick: t("common.savedViews.pick"),
        name: t("common.savedViews.name"),
        save: t("common.savedViews.save"),
        remove: t("common.savedViews.remove"),
        share: t("common.savedViews.share"),
      }}
      onApply={(id) => {
        const view = data?.find((v) => v.id === id);
        if (view) onApply(view.state);
      }}
      onSave={(name, shared) =>
        void run(() =>
          apiFetch("/saved-views", {
            method: "POST",
            body: { viewKey, name, state: current, shared },
          }),
        )
      }
      onRemove={(id) =>
        void run(() => apiFetch(`/saved-views/${id}`, { method: "DELETE" }))
      }
    />
  );
}
