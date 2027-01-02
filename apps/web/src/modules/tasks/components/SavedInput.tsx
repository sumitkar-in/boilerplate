import { Input } from "@boilerplate/ui-common";
import type { ComponentProps } from "react";
import { useFieldDraft } from "../hooks/useFieldDraft";

/** An input that saves when it is left, not on every key. */
export function SavedInput({
  value,
  onCommit,
  ...input
}: Omit<
  ComponentProps<typeof Input>,
  "value" | "onChange" | "onBlur" | "defaultValue"
> & {
  value: string;
  onCommit: (next: string) => unknown;
}) {
  return <Input {...input} {...useFieldDraft(value, onCommit)} />;
}
