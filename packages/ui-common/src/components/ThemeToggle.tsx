import React from 'react';
import { Moon, Sun } from 'lucide-react';

export interface UiThemeToggleProps {
  theme: 'light' | 'dark';
  onToggle: () => void;
  className?: string;
  showLabel?: boolean;
  lightLabel?: string;
  darkLabel?: string;
}

export const ThemeToggle: React.FC<UiThemeToggleProps> = ({
  theme,
  onToggle,
  className = '',
  showLabel = false,
  lightLabel = 'Light mode',
  darkLabel = 'Dark mode',
}) => {
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      className={`theme-toggle ${className}`.trim()}
      onClick={onToggle}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={isDark}
      title={isDark ? lightLabel : darkLabel}
    >
      {isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
      {showLabel && <span>{isDark ? lightLabel : darkLabel}</span>}
    </button>
  );
};
