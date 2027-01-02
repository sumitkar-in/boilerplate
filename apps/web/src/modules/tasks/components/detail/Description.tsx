import { TASK_LIMITS } from "@boilerplate/contracts";
import { Button, Textarea } from "@boilerplate/ui-common";
import { Bold, Code, Italic, Link, List, Pencil } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Markdown } from "./Markdown";

const MARKS = [
  { name: "bold", icon: Bold, before: "**", after: "**" },
  { name: "italic", icon: Italic, before: "*", after: "*" },
  { name: "list", icon: List, before: "- ", after: "" },
  { name: "link", icon: Link, before: "[", after: "](https://)" },
  { name: "code", icon: Code, before: "`", after: "`" },
] as const;

/** A task's description: formatted to read, Markdown to edit. */
export function Description({
  value,
  onSave,
}: {
  value: string;
  onSave: (value: string) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const mark = (before: string, after: string) => {
    const area = box.current?.querySelector("textarea");
    if (!area || draft === null) return;
    const { selectionStart: from, selectionEnd: to } = area;
    setDraft(
      draft.slice(0, from) + before + draft.slice(from, to) + after + draft.slice(to),
    );
    area.focus();
  };

  if (draft === null)
    return (
      <section aria-label={t("tasks.fields.description")}>
        <Button variant="ghost" size="sm" onClick={() => setDraft(value)}>
          <Pencil size={14} aria-hidden="true" /> {t("tasks.description.edit")}
        </Button>
        {value ? <Markdown source={value} /> : <p>{t("tasks.description.none")}</p>}
      </section>
    );

  return (
    <div ref={box} className="flex flex-col gap-2">
      <div className="flex gap-1">
        {MARKS.map(({ name, icon: Icon, before, after }) => (
          <Button
            key={name}
            variant="outline"
            size="sm"
            aria-label={t(`tasks.description.${name}`)}
            onClick={() => mark(before, after)}
          >
            <Icon size={14} aria-hidden="true" />
          </Button>
        ))}
      </div>
      <Textarea
        label={t("tasks.fields.description")}
        maxLength={TASK_LIMITS.descriptionLength}
        rows={8}
        autoFocus
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <div className="flex gap-2">
        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            const next = draft.trim();
            if (next === value) return setDraft(null);
            void onSave(next).then((ok) => ok !== false && setDraft(null));
          }}
        >
          {t("tasks.description.save")}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setDraft(null)}>
          {t("tasks.description.cancel")}
        </Button>
      </div>
    </div>
  );
}
