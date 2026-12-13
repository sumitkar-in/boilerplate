import type { ModuleConfig } from "@boilerplate/contracts";

// Read by core/module-loader.ts for the nav entry. `key` matches the backend feature.json.
export const moduleConfig: ModuleConfig = {
  key: "accounting",
  label: "Accounting",
  navLabel: "Accounting",
  navLabelKey: "accounting.title",
  icon: "Landmark",
  category: "Business",
  order: 20,
};
