import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { Button, useAsyncData } from "@boilerplate/ui-common";
import { cancelJourney, getJourney, inviteJoiner } from "../api/onboarding";
import { JourneyFiles } from "../components/JourneyFiles";
import { JourneyTasks } from "../components/JourneyTasks";
import { useAct } from "../components/useAct";

export function JourneyPage() {
  const { t } = useTranslation();
  const act = useAct();
  const { id = "" } = useParams();
  const load = useCallback(() => getJourney(id), [id]);
  const { data, reload, error } = useAsyncData(
    load,
    t("onboarding.loadFailed"),
  );
  const [link, setLink] = useState<string | null>(null);
  if (!data) return <p>{error}</p>;
  const refresh = () => void reload();

  const invite = () =>
    act(async () => setLink((await inviteJoiner(id)).link)).then(refresh);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h1 className="text-base font-semibold">
          {data.employeeName} · {data.joiningDate} ·{" "}
          {t(`onboarding.journeyStatuses.${data.status}`)}
        </h1>
        <div className="flex max-md:flex-wrap items-center gap-2">
          <span>{t(`onboarding.access.${data.access.status}`)}</span>
          {!(data.access.status === "active" && data.access.linked) && (
            <Button size="sm" variant="primary" onClick={() => void invite()}>
              {t("onboarding.invite")}
            </Button>
          )}
          {data.status === "active" && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void act(() => cancelJourney(id)).then(refresh)}
            >
              {t("onboarding.cancelJourney")}
            </Button>
          )}
        </div>
      </div>
      {link && (
        <p className="mb-3 break-all">
          {t("onboarding.inviteLink")} <code>{link}</code>
        </p>
      )}
      <JourneyTasks
        tasks={data.tasks}
        journeyStatus={data.status}
        joinerUserId={data.access.userId}
        onChanged={refresh}
      />
      <JourneyFiles employeeId={data.employeeId} />
    </>
  );
}
