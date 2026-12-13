# Frontend (React + Vite web, React Native + Expo mobile)

Legend: **[now]** already true in the boilerplate · **[adopt]** introduce with the first module that needs it (CRM / Accounting / HRMS / Payroll) · **[later]** hardening backlog.

1. **Module per feature** [now]: `apps/web/src/modules/<key>/{api,components,hooks,pages,store}` with `module.config.ts` and `routes.tsx`; lazy-loaded by `core/module-loader.ts` only when the tenant has the feature key.
2. **Lists** [now]: `AdvancedDataTable` from `packages/ui-common`; search/filter/sort/pagination server-side only; never filter fetched arrays on the client.
3. **Page layouts** [now]: pick one of the `skills/page-view-*` layouts (table-list, kanban for CRM pipelines, cards, dashboard, settings, document-editor); custom = generate the closest, then edit.
4. **Thin pages**: data hook, columns builder and modal components; components <= 150 lines.
5. **i18n** [now]: every string through `useTranslation()` (i18next); no concatenated sentences; dates/numbers via locale helpers.
6. **Icons/style**: `lucide-react`, no emojis; tokens/theme from `packages/ui-common`.
7. **Money** [adopt]: amounts travel as strings of minor units + currency; a money input/display component; never `Number()` on money.
8. **Permissions and features** [now]: hide actions the user cannot perform and menu items for disabled features; the API remains the control.
9. **Forms**: map server 422 field errors to inputs; warn on unsaved changes; extract error messages from response bodies in HTTP clients.
10. **Accessibility** [adopt]: WCAG 2.2 AA targets: keyboard paths, focus management, labels, contrast, reduced motion.
11. **Performance**: route-level code splitting (already via module loader), virtualise long lists, avoid shipping chart libraries on non-dashboard routes.
12. **Mobile** [now: scaffold]: shares contracts/types; offline only where a workflow needs it (e.g. attendance punch) with explicit sync states.
