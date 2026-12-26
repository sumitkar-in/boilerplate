export const WIDGETS = ["figures", "gst", "chart", "breakdown"] as const;
export type Widget = (typeof WIDGETS)[number];
export type DashboardView = { hidden: Widget[] };
