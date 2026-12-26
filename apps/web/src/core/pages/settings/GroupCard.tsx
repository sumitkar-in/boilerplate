import { Button, MultiSelectList } from "@boilerplate/ui-common";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { GroupPerson, UserGroup } from "../../api-client";

export function GroupCard({
  group,
  people,
  onMembers,
  onRemove,
}: {
  group: UserGroup;
  people: GroupPerson[];
  onMembers: (userIds: string[]) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  return (
    <section className="card flex flex-col gap-2" aria-label={group.name}>
      <div className="flex items-center justify-between gap-2">
        <h2>{group.name}</h2>
        {group.directoryManaged ? (
          <span className="text-sm">{t("userGroups.managed")}</span>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            aria-label={t("userGroups.remove")}
            onClick={onRemove}
          >
            <Trash2 size={14} aria-hidden="true" />
          </Button>
        )}
      </div>
      {group.directoryManaged ? (
        <ul aria-label={t("userGroups.members")} className="text-sm">
          {people
            .filter((p) => group.userIds.includes(p.userId))
            .map((p) => (
              <li key={p.userId}>{p.name || p.email}</li>
            ))}
        </ul>
      ) : (
        <MultiSelectList
          title={t("userGroups.members")}
          options={people.map((p) => ({
            id: p.userId,
            label: p.name || p.email,
          }))}
          selected={group.userIds}
          onChange={onMembers}
        />
      )}
    </section>
  );
}
