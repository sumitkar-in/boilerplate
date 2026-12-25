import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/** Where a request came from, for sign-in records and the session list. */
export type ClientInfo = { ip: string | null; userAgent: string | null };

const IP_MAX = 64;
const USER_AGENT_MAX = 200;
const storage = new AsyncLocalStorage<ClientInfo>();

export const clientInfo = (): ClientInfo =>
  storage.getStore() ?? { ip: null, userAgent: null };

@Injectable()
export class ClientInfoMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction): void {
    storage.run(
      {
        ip: req.ip?.slice(0, IP_MAX) ?? null,
        userAgent: req.get('user-agent')?.slice(0, USER_AGENT_MAX) ?? null,
      },
      () => next(),
    );
  }
}
