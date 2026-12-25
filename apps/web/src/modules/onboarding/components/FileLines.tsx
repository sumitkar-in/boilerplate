import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { StatusPill } from "@boilerplate/ui-common";
import type { FileReview } from "../api/onboarding";
import { Line } from "./Section";

/** Uploaded files and where each one's check stands. */
export function FileLines({
  files,
  actions,
}: {
  files: FileReview[];
  actions?: (file: FileReview) => ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <ul>
      {files.map((f) => (
        <Line
          key={f.id}
          title={f.title}
          detail={[f.fileName, f.reason].filter(Boolean).join(" · ")}
        >
          <StatusPill
            tone={
              f.decision === "approved"
                ? "success"
                : f.decision === "rejected"
                  ? "danger"
                  : "warning"
            }
            label={t(`onboarding.decisions.${f.decision ?? "waiting"}`)}
          />
          {actions?.(f)}
        </Line>
      ))}
    </ul>
  );
}
