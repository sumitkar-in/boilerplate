import {
  Body,
  Controller,
  createParamDecorator,
  Delete,
  ExecutionContext,
  Get,
  Header,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { scimLimits } from '../config/scim.config';
import {
  parseGroupPatch,
  parseMembers,
  parseText,
  parseUser,
  parseUserPatch,
  type ScimGroupChange,
} from './domain/scim-request';
import { SCIM_TYPE, ScimErrorFilter } from './scim-error.filter';
import { ScimGroupsService } from './scim-groups.service';
import type { ScimCaller } from './scim-token.service';
import { ScimUsersService } from './scim-users.service';
import { ScimGuard, type ScimHttpRequest } from './scim.guard';

const Caller = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<ScimHttpRequest>().scim,
);

/** A whole group as sent: what it names replaces what was there. */
const wholeGroup = (body: Record<string, unknown>): ScimGroupChange => ({
  displayName: parseText(body.displayName, 'displayName'),
  externalId: parseText(body.externalId, 'externalId'),
  members: parseMembers(body.members ?? []),
  add: [],
  remove: [],
});

/**
 * SCIM 2.0, called by a company's identity provider. No session: the company is the one its token was
 * made for. Bodies vary by provider, so they are read by domain/scim-request rather than a DTO.
 */
@ApiTags('SCIM')
@Controller('scim/v2')
@Public()
@UseGuards(ScimGuard)
@UseFilters(ScimErrorFilter)
@Throttle({ default: { limit: scimLimits().perMinute, ttl: 60_000 } })
export class ScimController {
  constructor(
    private readonly users: ScimUsersService,
    private readonly groups: ScimGroupsService,
  ) {}

  @Get('ServiceProviderConfig')
  @Header('Content-Type', SCIM_TYPE)
  capabilities() {
    return {
      schemas: ['urn:ietf:params:scim:schemas:core:2.0:ServiceProviderConfig'],
      patch: { supported: true },
      bulk: { supported: false, maxOperations: 0, maxPayloadSize: 0 },
      filter: { supported: true, maxResults: scimLimits().pageSize },
      changePassword: { supported: false },
      sort: { supported: false },
      etag: { supported: false },
      authenticationSchemes: [
        { type: 'oauthbearertoken', name: 'Bearer token' },
      ],
    };
  }

  @Get('Users')
  @Header('Content-Type', SCIM_TYPE)
  listUsers(
    @Caller() caller: ScimCaller,
    @Query() query: Record<string, unknown>,
  ) {
    return this.users.list(caller, query);
  }

  @Get('Users/:id')
  @Header('Content-Type', SCIM_TYPE)
  getUser(@Caller() caller: ScimCaller, @Param('id') id: string) {
    return this.users.get(caller, id);
  }

  @Post('Users')
  @Header('Content-Type', SCIM_TYPE)
  createUser(
    @Caller() caller: ScimCaller,
    @Body() body: Record<string, unknown>,
  ) {
    return this.users.create(caller, parseUser(body));
  }

  @Put('Users/:id')
  @Header('Content-Type', SCIM_TYPE)
  replaceUser(
    @Caller() caller: ScimCaller,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.users.update(caller, id, parseUser(body));
  }

  @Patch('Users/:id')
  @Header('Content-Type', SCIM_TYPE)
  patchUser(
    @Caller() caller: ScimCaller,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.users.update(caller, id, parseUserPatch(body));
  }

  @Delete('Users/:id')
  @HttpCode(204)
  async deleteUser(@Caller() caller: ScimCaller, @Param('id') id: string) {
    await this.users.remove(caller, id);
  }

  @Get('Groups')
  @Header('Content-Type', SCIM_TYPE)
  listGroups(
    @Caller() caller: ScimCaller,
    @Query() query: Record<string, unknown>,
  ) {
    return this.groups.list(caller, query);
  }

  @Get('Groups/:id')
  @Header('Content-Type', SCIM_TYPE)
  getGroup(@Caller() caller: ScimCaller, @Param('id') id: string) {
    return this.groups.get(caller, id);
  }

  @Post('Groups')
  @Header('Content-Type', SCIM_TYPE)
  createGroup(
    @Caller() caller: ScimCaller,
    @Body() body: Record<string, unknown>,
  ) {
    return this.groups.create(caller, wholeGroup(body));
  }

  @Put('Groups/:id')
  @Header('Content-Type', SCIM_TYPE)
  replaceGroup(
    @Caller() caller: ScimCaller,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.groups.update(caller, id, wholeGroup(body));
  }

  @Patch('Groups/:id')
  @Header('Content-Type', SCIM_TYPE)
  patchGroup(
    @Caller() caller: ScimCaller,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.groups.update(caller, id, parseGroupPatch(body));
  }

  @Delete('Groups/:id')
  @HttpCode(204)
  async deleteGroup(@Caller() caller: ScimCaller, @Param('id') id: string) {
    await this.groups.remove(caller, id);
  }
}
