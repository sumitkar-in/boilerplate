# Frontend

1. One design system (`libs/ui`), tokens only, tenant theming via CSS variables.
2. Accessibility WCAG 2.2 AA: keyboard paths, focus management, labels, contrast, reduced motion; axe in CI.
3. i18n with ICU messages; CLDR formats; RTL layouts; no concatenated strings.
4. Money: `MoneyInput`/`MoneyDisplay` only; amounts travel as strings; never `Number()` on money.
5. Server state via a query cache (TanStack Query) keyed by tenant; invalidate on mutations and SSE events.
6. Entitlements: `can()` from `/me/entitlements` is the only gate; never hard-code plan names.
7. Forms from shared Zod schemas; map server 422 errors to fields; unsaved-changes guard.
8. Performance budgets: initial JS ≤ 250 KB gz per app shell; route-level code splitting; virtualise long lists.
9. Offline only where needed (assets scanning PWA) with explicit sync states.
10. Visual regression on Storybook for core components.
