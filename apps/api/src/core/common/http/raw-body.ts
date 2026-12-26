import { json, raw } from 'express';
import type { NextFunction, Request, Response } from 'express';
import type { INestApplication } from '@nestjs/common';
import { scimLimits } from '../../config/scim.config';
import { storeHookLimits } from '../../config/store.config';

/**
 * Signed deliveries are checked against the bytes as sent, so these paths get them unparsed. Used by the server
 * and the tests, before the app starts, so that the global JSON parser leaves the body alone.
 */
export function useRawBodies(app: INestApplication) {
  const parser = raw({
    type: () => true,
    limit: storeHookLimits().maxBytes,
  });
  // Keep the wrapper: Nest skips its global parsers if it finds one by name.
  app.use(
    '/api/v1/retail/store-hooks',
    (req: Request, res: Response, next: NextFunction) => parser(req, res, next),
  );
}

/** Identity providers send `application/scim+json`, which the global JSON parser does not read. */
export function useScimBodies(app: INestApplication) {
  const parser = json({
    type: ['application/scim+json', 'application/json'],
    limit: scimLimits().bodyBytes,
  });
  app.use('/api/v1/scim', (req: Request, res: Response, next: NextFunction) =>
    parser(req, res, next),
  );
}
