import { TASK_REACTIONS, type TaskReaction } from "@boilerplate/contracts";
import { Button } from "@boilerplate/ui-common";
import {
  Check,
  Eye,
  Heart,
  PartyPopper,
  ThumbsUp,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { TaskComment } from "../../api";

const ICONS: Record<TaskReaction, LucideIcon> = {
  like: ThumbsUp,
  love: Heart,
  celebrate: PartyPopper,
  seen: Eye,
  done: Check,
};

export function Reactions({
  reactions,
  onToggle,
}: {
  reactions: TaskComment["reactions"];
  onToggle: (kind: TaskReaction, on: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex flex-wrap gap-1">
      {TASK_REACTIONS.map((kind) => {
        const Icon = ICONS[kind];
        const found = reactions.find((r) => r.kind === kind);
        return (
          <Button
            key={kind}
            variant={found?.mine ? "outline" : "ghost"}
            size="sm"
            aria-pressed={!!found?.mine}
            aria-label={t(`tasks.reactions.${kind}`)}
            title={t(`tasks.reactions.${kind}`)}
            onClick={() => onToggle(kind, !found?.mine)}
          >
            <Icon size={13} aria-hidden="true" /> {found?.count}
          </Button>
        );
      })}
    </span>
  );
}
