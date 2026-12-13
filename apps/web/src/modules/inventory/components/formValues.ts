/** Text of a form value, trimmed; empty when absent. */
export const text = (v: Record<string, unknown>, key: string) =>
  String(v[key] ?? "").trim();
/** An optional column: empty clears it. */
export const optional = (v: Record<string, unknown>, key: string) =>
  text(v, key) || null;
/** A column the server generates when it is left out. */
export const generated = (v: Record<string, unknown>, key: string) =>
  text(v, key) || undefined;
