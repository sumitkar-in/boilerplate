import React from 'react';
import type { Preview } from '@storybook/react-vite';
import '../src/index.css';
import i18n from '../src/core/i18n/i18n';
import { applyTheme, type ThemeMode } from '../src/core/theme';

const preview: Preview = {
  globalTypes: {
    theme: {
      name: 'Theme',
      description: 'Global theme for components',
      defaultValue: 'light',
      toolbar: {
        icon: 'circlehollow',
        items: [
          { value: 'light', title: 'Light' },
          { value: 'dark', title: 'Dark' },
        ],
        dynamicTitle: true,
      },
    },
    direction: {
      name: 'Direction',
      description: 'Text direction (LTR / RTL)',
      defaultValue: 'ltr',
      toolbar: {
        icon: 'transfer',
        items: [
          { value: 'ltr', title: 'LTR' },
          { value: 'rtl', title: 'RTL' },
        ],
        dynamicTitle: true,
      },
    },
    locale: {
      name: 'Locale',
      description: 'i18n locale',
      defaultValue: 'en',
      toolbar: {
        icon: 'globe',
        items: [
          { value: 'en', title: 'English' },
          { value: 'ar', title: 'Arabic (RTL)' },
          { value: 'hi', title: 'Hindi' },
        ],
        dynamicTitle: true,
      },
    },
  },
  decorators: [
    (Story, context) => {
      const theme = (context.globals.theme as ThemeMode) ?? 'light';
      const locale = (context.globals.locale as string) ?? 'en';
      const direction =
        context.globals.direction === 'rtl' || locale === 'ar' ? 'rtl' : 'ltr';

      React.useEffect(() => {
        applyTheme(theme);
        document.documentElement.dir = direction;
        document.documentElement.lang = locale;
        void i18n.changeLanguage(locale);
      }, [theme, direction, locale]);

      return (
        <div
          dir={direction}
          className="min-h-screen p-4 bg-[var(--bg)] text-[var(--text)]"
        >
          <Story />
        </div>
      );
    },
  ],
  parameters: {
    controls: { expanded: true },
  },
};

export default preview;
