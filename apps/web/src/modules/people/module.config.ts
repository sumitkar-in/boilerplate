import type { ModuleConfig } from "@boilerplate/contracts";

// Read by core/module-loader.ts for the nav entry. `key` matches the backend feature.json.
export const moduleConfig: ModuleConfig = {
  key: "people",
  label: "People",
  navLabel: "People",
  navLabelKey: "people.title",
  icon: "UserCheck",
  category: "People",
  order: 5,
};
