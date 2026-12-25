import type { SchemaFieldSpec } from "@boilerplate/ui-common";

type Translate = (key: string) => string;
type Extra = Partial<SchemaFieldSpec>;

export const field = (
  key: string,
  label: string,
  extra: Extra = {},
): SchemaFieldSpec => ({ key, label, ...extra });

/** A select whose option labels live under `prefix` in the translations. */
export const choice = (
  t: Translate,
  key: string,
  label: string,
  values: readonly string[],
  prefix: string,
): SchemaFieldSpec => ({
  key,
  label,
  type: "select",
  required: true,
  options: [
    { value: "", label: "" },
    ...values.map((value) => ({ value, label: t(`${prefix}.${value}`) })),
  ],
});

export const picker = (
  key: string,
  label: string,
  rows: readonly { id: string; name: string }[],
): SchemaFieldSpec => ({
  key,
  label,
  type: "select",
  required: true,
  options: [
    { value: "", label: "" },
    ...rows.map((r) => ({ value: r.id, label: r.name })),
  ],
});
