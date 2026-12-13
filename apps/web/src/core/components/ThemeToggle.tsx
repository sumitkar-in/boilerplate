import { useEffect, useState } from "react";
import { ThemeToggle as UiThemeToggle } from "@boilerplate/ui-common";
import {
  applyTheme,
  getInitialTheme,
  storeTheme,
  type ThemeMode,
} from "../theme";

type ThemeToggleProps = {
  className?: string;
  showLabel?: boolean;
};

export function ThemeToggle({
  className = "",
  showLabel = false,
}: ThemeToggleProps) {
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  function toggleTheme() {
    setTheme((current) => {
      const next = current === "dark" ? "light" : "dark";
      storeTheme(next);
      return next;
    });
  }

  return (
    <UiThemeToggle
      theme={theme}
      onToggle={toggleTheme}
      className={className}
      showLabel={showLabel}
    />
  );
}
