import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { ScimInputError } from './domain/scim-request';

export const SCIM_TYPE = 'application/scim+json';

/** Errors in the shape identity providers read. */
@Catch()
export class ScimErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ScimErrorFilter.name);

  catch(error: unknown, host: ArgumentsHost) {
    const { status, detail, scimType } = this.describe(error);
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(status)
      .type(SCIM_TYPE)
      .send(
        JSON.stringify({
          schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'],
          status: String(status),
          scimType,
          detail,
        }),
      );
  }

  private describe(error: unknown) {
    if (error instanceof ScimInputError)
      return { status: 400, detail: error.message, scimType: error.scimType };
    if (error instanceof HttpException) {
      const body = error.getResponse() as { scimType?: string };
      return {
        status: error.getStatus(),
        detail: error.message,
        scimType:
          body.scimType ??
          (error.getStatus() === 409 ? 'uniqueness' : undefined),
      };
    }
    const cause = error as { code?: string; cause?: { code?: string } };
    if ((cause.cause?.code ?? cause.code) === '23505')
      return { status: 409, detail: 'Already exists', scimType: 'uniqueness' };
    // The message may quote what was sent, so only its kind is logged.
    this.logger.error(
      `SCIM request failed: ${error instanceof Error ? error.name : 'unknown'}`,
    );
    return { status: 500, detail: 'Something went wrong' };
  }
}
