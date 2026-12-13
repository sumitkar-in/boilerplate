import type { ModuleConfig } from "@boilerplate/contracts";

// Read by core/module-loader.ts for the nav entry. `key` matches the backend feature.json.
export const moduleConfig: ModuleConfig = {
  key: "loans",
  label: "Loans",
  navLabel: "Loans",
  navLabelKey: "loans.title",
  icon: "Banknote",
  category: "Business",
  order: 36,
};
