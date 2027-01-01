import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import {
  applyWaiting,
  listDevices,
  listEnrolments,
  listWaiting,
  removeEnrolment,
  type Device,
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
  const [editing, setEditing] = useState<{ device?: Device }>();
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

  async function remove(id: string) {
    try {
      await removeEnrolment(id);
      refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  return (
    <>
      <div className="mb-3 flex max-md:flex-wrap gap-2">
        <Button size="sm" onClick={() => setEditing({})}>
          {t("attendance.devices.add")}
        </Button>
        <Button size="sm" onClick={() => setEnrol({})}>
          {t("attendance.devices.enrol")}
        </Button>
      </div>
      <DeviceList
        devices={devices.data ?? []}
        onEdit={(device) => setEditing({ device })}
        onUploaded={refresh}
      />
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
        actions={(r) => (
          <Button size="sm" onClick={() => void remove(r.id)}>
            {t("attendance.devices.remove")}
          </Button>
        )}
      />
      {editing && (
        <DeviceForm
          device={editing.device}
          onClose={() => setEditing(undefined)}
          onDone={refresh}
        />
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
