import { useState, type ChangeEvent } from "react";

/** Text typed into a field, saved when the field is left and put back when the save is refused. */
export function useFieldDraft(
  value: string,
  /** Resolves to false when it was refused. */
  commit: (next: string) => unknown,
) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(value);
  }
  return {
    value: draft,
    onChange: (event: ChangeEvent<HTMLInputElement>) =>
      setDraft(event.target.value),
    onBlur: async () => {
      if (draft !== value && (await commit(draft)) === false) setDraft(value);
    },
  };
}
