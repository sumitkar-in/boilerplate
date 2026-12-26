import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import {
  getSettings,
  listRunRequests,
  postRunRequest,
  saveSettings,
} from "../api/assets";

/** Whether runs need a second person, and the runs waiting. */
export function RunApproval({
  version,
  onPosted,
  onSetting,
}: {
  version: number;
  onPosted: () => void;
  onSetting: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saved, setSaved] = useState(0);
  const load = useCallback(
    () =>
      Promise.all([getSettings(), listRunRequests()]).then((r) => ({
        r,
        version,
        saved,
      })),
    [version, saved],
  );
  const { data } = useAsyncData(load, t("assets.loadFailed"));
  if (!data) return null;
  const [settings, requests] = data.r;

  async function act(work: () => Promise<unknown>, done: () => void) {
    try {
      await work();
      done();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("assets.loadFailed"),
        "error",
      );
    }
  }

  return (
    <div className="flex flex-col gap-2 text-sm">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={settings.depreciationApproval}
          onChange={(e) =>
            void act(
              () => saveSettings({ depreciationApproval: e.target.checked }),
              () => {
                setSaved((n) => n + 1);
                onSetting();
              },
            )
          }
        />
        {t("assets.depreciation.needsApproval")}
      </label>
      {requests.map((r) => (
        <div key={r.id} className="flex items-center gap-2">
          <span>
            {r.periodEnd} · {t(`assets.depreciation.status.${r.status}`)}
          </span>
          {r.status === "approved" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void act(() => postRunRequest(r.id), onPosted)}
            >
              {t("assets.depreciation.postApproved")}
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
