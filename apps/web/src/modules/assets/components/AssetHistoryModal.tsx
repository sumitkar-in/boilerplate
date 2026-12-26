import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, useAsyncData } from "@boilerplate/ui-common";
import { assetHistory, type Asset } from "../api/assets";
import { AssetEventForm } from "./AssetEventForm";
import { money } from "./money";

/** What was depreciated and what happened to one asset in service. */
export function AssetHistoryModal({
  asset,
  canChange,
  onClose,
  onDone,
}: {
  asset: Asset;
  canChange: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [version, setVersion] = useState(0);
  const load = useCallback(
    () => assetHistory(asset.id).then((r) => ({ r, version })),
    [asset.id, version],
  );
  const { data } = useAsyncData(load, t("assets.loadFailed"));
  const [events, schedule] = data?.r ?? [[], []];
  const m = (v: string) => money(v, asset.currency, i18n.language);

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("assets.history.title", { no: asset.assetNo })}
    >
      <div className="flex flex-col gap-4 text-sm">
        <ul>
          {events.map((e) => (
            <li key={e.id}>
              {e.eventDate} · {t(`assets.history.kinds.${e.kind}`)}
              {e.amountMinor ? ` · ${m(e.amountMinor)}` : ""}
              {e.note ? ` · ${e.note}` : ""}
            </li>
          ))}
          {schedule.map((l) => (
            <li key={l.toDate}>
              {l.toDate} · {t("assets.history.depreciation")} {m(l.amountMinor)}{" "}
              · {t("assets.register.bookValue")} {m(l.bookValueAfterMinor)}
            </li>
          ))}
        </ul>
        {!events.length && !schedule.length && (
          <p>{t("assets.history.empty")}</p>
        )}
        {canChange && asset.status === "active" && (
          <AssetEventForm
            asset={asset}
            onDone={() => {
              setVersion((n) => n + 1);
              onDone();
            }}
          />
        )}
      </div>
    </Modal>
  );
}
