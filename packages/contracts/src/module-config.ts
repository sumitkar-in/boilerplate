export type ModuleConfig = {
  key: string;
  label: string;
  navLabel?: string;
  navLabelKey?: string;
  path?: string;
  /** Sidebar group the module sits under, for example "Business" or "Workspace". */
  category?: string;
  /** Position inside the group (ascending); modules without one sort after those with one, by label. */
  order?: number;
  icon?: string;
  /** Sidebar entries of the module's own pages, shown instead of one entry for the module. */
  navLinks?: ReadonlyArray<{ path: string; label: string }>;
};
