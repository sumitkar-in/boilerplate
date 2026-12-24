import { Transform } from 'class-transformer';

/** Trims before validation, so whitespace-only input fails `@IsNotEmpty`. */
export const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );
