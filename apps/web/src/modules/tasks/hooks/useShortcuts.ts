import { taskShortcutFor, type TaskShortcut } from "@boilerplate/contracts";
import { useEffect, useRef } from "react";

const busy = () => {
  const at = document.activeElement as HTMLElement | null;
  return (
    !!at?.closest("input, textarea, select, [contenteditable='true']") ||
    !!document.querySelector("[role='dialog']")
  );
};

export function useShortcuts(act: (shortcut: TaskShortcut) => void) {
  const latest = useRef(act);
  useEffect(() => {
    latest.current = act;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const shortcut = taskShortcutFor({
        key: event.key,
        withModifier: event.ctrlKey || event.metaKey || event.altKey,
        busy: busy(),
      });
      if (!shortcut) return;
      event.preventDefault();
      latest.current(shortcut);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
