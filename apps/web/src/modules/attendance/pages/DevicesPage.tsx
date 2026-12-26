import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import {
  applyWaiting,
  listDevices,
  listEnrolments,
  listWaiting,
} from "../api/devices";
import { ServerListPage } from "../../../core/components/ServerListPage";
import { DeviceForm } from "../components/DeviceForm";
import { DeviceList } from "../components/DeviceList";
import { EnrolForm } from "../components/EnrolForm";
import { WaitingList } from "../components/WaitingList";
import { enrolmentColumns } from "../deviceColumns";

export function DevicesPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("attendance.failed");
  const devices = useAsyncData(listDevices, failed);
  const waiting = useAsyncData(listWaiting, failed);
  const [adding, setAdding] = useState(false);
  const [enrol, setEnrol] = useState<Record<string, string>>();
  const [version, setVersion] = useState(0);
  const refresh = () => {
    setVersion((n) => n + 1);
    void waiting.reload();
    void devices.reload();
  };

  async function apply(deviceId: string) {
    try {
      const { added } = await applyWaiting(deviceId);
      showToast(t("attendance.devices.applied", { added }), "success");
      refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  return (
    <>
      <div className="mb-3 flex gap-2">
        <Button size="sm" onClick={() => setAdding(true)}>
          {t("attendance.devices.add")}
        </Button>
        <Button size="sm" onClick={() => setEnrol({})}>
          {t("attendance.devices.enrol")}
        </Button>
      </div>
      <DeviceList devices={devices.data ?? []} onUploaded={refresh} />
      <WaitingList
        rows={waiting.data ?? []}
        onEnrol={setEnrol}
        onApply={(id) => void apply(id)}
      />
      <h3>{t("attendance.devices.enrolments")}</h3>
      <ServerListPage
        key={version}
        title={t("attendance.devices.enrolments")}
        emptyMessage={t("attendance.devices.noEnrolments")}
        searchPlaceholder={t("attendance.devices.searchNumber")}
        loadFailed={failed}
        load={listEnrolments}
        columns={enrolmentColumns(t, devices.data ?? [])}
        rowKey={(r) => r.id}
      />
      {adding && (
        <DeviceForm onClose={() => setAdding(false)} onDone={refresh} />
      )}
      {enrol && (
        <EnrolForm
          devices={devices.data ?? []}
          initial={enrol}
          onClose={() => setEnrol(undefined)}
          onDone={refresh}
        />
      )}
    </>
  );
}
