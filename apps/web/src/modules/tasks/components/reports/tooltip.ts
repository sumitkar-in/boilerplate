/** Chart tooltips in the theme's own colours; the library's are fixed to black on white. */
export const TOOLTIP = {
  contentStyle: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 6,
    color: "var(--text)",
  },
  labelStyle: { color: "var(--text-h)" },
  itemStyle: { color: "var(--text)" },
  cursor: { fill: "var(--surface-hover)", stroke: "var(--border)" },
};
