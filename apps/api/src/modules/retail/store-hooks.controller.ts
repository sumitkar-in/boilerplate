import {
  Controller,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { Public } from '../../core/common/decorators/public.decorator';
import { storeHookLimits } from '../../core/config/store.config';
import { StoresService } from './stores.service';

/** Where online shops deliver their orders. Public by necessity; each delivery is signed (ADR 0130). */
@Controller('retail/store-hooks')
@UseGuards(ThrottlerGuard)
export class StoreHooksController {
  constructor(private readonly stores: StoresService) {}

  @Post(':tenant/:connectionId')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: storeHookLimits().perMinute, ttl: 60_000 } })
  receive(
    @Param('tenant') tenant: string,
    @Param('connectionId') connectionId: string,
    @Req() req: Request,
  ) {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    return this.stores.receive(tenant, connectionId, raw, req.headers);
  }
}
