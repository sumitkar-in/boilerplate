import type { ModuleConfig } from "@boilerplate/contracts";

// Read by core/module-loader.ts for the nav entry. `key` matches the backend feature.json.
export const moduleConfig: ModuleConfig = {
  key: "assets",
  label: "Assets",
  navLabel: "Assets",
  navLabelKey: "assets.title",
  icon: "Briefcase",
  category: "Business",
  order: 35,
};
