import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getBurndown, type BurndownPoint } from "../../api";

const WIDTH = 320;
const HEIGHT = 120;

export function Burndown({ sprintId }: { sprintId: string }) {
  const { t } = useTranslation();
  const [points, setPoints] = useState<BurndownPoint[]>([]);
  useEffect(() => {
    getBurndown(sprintId).then(setPoints, () => setPoints([]));
  }, [sprintId]);

  if (points.length < 2) return <p>{t("tasks.sprint.noBurndown")}</p>;
  const max = Math.max(1, ...points.map((p) => p.remaining));
  const line = (key: "remaining" | "ideal") =>
    points
      .map(
        (p, i) =>
          `${(i / (points.length - 1)) * WIDTH},${HEIGHT - (p[key] / max) * HEIGHT}`,
      )
      .join(" ");

  return (
    <figure>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="w-full max-w-md"
        role="img"
        aria-label={t("tasks.sprint.burndown")}
      >
        <polyline
          points={line("ideal")}
          fill="none"
          stroke="var(--text-muted)"
          strokeDasharray="4"
        />
        <polyline
          points={line("remaining")}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={2}
        />
      </svg>
      <figcaption>
        {t("tasks.sprint.remaining", { count: points.at(-1)?.remaining })}
      </figcaption>
    </figure>
  );
}
