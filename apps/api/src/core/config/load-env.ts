import { resolve } from 'node:path';
import { config } from 'dotenv';

// Resolved relative to this file rather than process.cwd() — `pnpm
// --filter api ...` runs with cwd=apps/api, not the repo root, so a bare
// `dotenv/config` (which defaults to `${cwd}/.env`) silently finds nothing.
// Imported first in main.ts/worker.main.ts so env is populated before
// AppModule/WorkerModule evaluate ConfigModule.forRoot().
config({ path: resolve(__dirname, '../../../../..', '.env') });
