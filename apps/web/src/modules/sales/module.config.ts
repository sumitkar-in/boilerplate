import type { ModuleConfig } from "@boilerplate/contracts";

// Read by core/module-loader.ts for the nav entry. `key` matches the backend feature.json.
export const moduleConfig: ModuleConfig = {
  key: "sales",
  label: "Sales",
  navLabel: "Sales",
  navLabelKey: "sales.title",
  icon: "FileText",
  category: "Business",
  order: 34,
};
