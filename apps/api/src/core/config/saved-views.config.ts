import { registerAs } from '@nestjs/config';

const int = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

/** Limits on saved list views. Defaults are declared here, once. */
export const savedViewsConfig = registerAs('savedViews', () => ({
  maxPerList: int('SAVED_VIEWS_MAX_PER_LIST', 30),
  maxStateChars: int('SAVED_VIEWS_MAX_STATE_CHARS', 8000),
}));

export type SavedViewsConfig = ReturnType<typeof savedViewsConfig>;
