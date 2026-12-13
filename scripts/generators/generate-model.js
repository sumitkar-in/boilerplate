#!/usr/bin/env node
//
// generate-model.js
//
// Adds one model to an EXISTING multi-resource module (accounting, hrms, payroll, ...):
//   entity, create/update DTOs, a thin service on TenantCrudService, a controller with
//   <module>:<resource>:<action> permissions, the CREATE TABLE appended to the module's
//   migrations/0001_init.sql, and registration in <module>.module.ts.
// It does NOT touch the web or mobile apps: multi-resource modules have one frontend module with tabs.
//
// Usage:
//   node scripts/generators/generate-model.js --module=accounting --model=ledger --prefix=ac \
//     --fields=name:string,code:string,groupId:uuid?,isContra:boolean
//
// Field syntax: name:type, where type is string|text|email|phone|number|boolean|date|uuid and a
// trailing "?" makes the column nullable. Money, enums and foreign keys are refined by hand afterwards.

const fs = require('fs');
const path = require('path');
const { toCamelCase, toKebabCase, toPascalCase, toSnakeCase, toTitleCase } = require('./_lib/casing');
const { fail, log, note, ok } = require('./_lib/log');
const { parseArgs } = require('./_lib/parse-args');
const { repoRoot, writeFile } = require('./_lib/fs-helpers');

const ROOT = repoRoot(__filename);
const TYPES = new Set(['string', 'text', 'email', 'phone', 'number', 'boolean', 'date', 'uuid']);

function usage() {
  console.log(`
Usage:
  node scripts/generators/generate-model.js --module=<existing module> --model=<model> --fields=<name:type[?],...> [--prefix=<table prefix>] [--migration=000N_name.sql]

Types: ${Array.from(TYPES).join(', ')}  (suffix "?" = nullable)
Example:
  pnpm generate:model --module=accounting --prefix=ac --model=ledger --fields=name:string,code:string,groupId:uuid?,isContra:boolean
`);
  process.exit(1);
}

function pluralizeKebab(key) {
  const parts = key.split('-');
  const last = parts[parts.length - 1];
  if (last.endsWith('y') && !/[aeiou]y$/.test(last)) parts[parts.length - 1] = `${last.slice(0, -1)}ies`;
  else if (!last.endsWith('s')) parts[parts.length - 1] = `${last}s`;
  return parts.join('-');
}

function parseFields(raw) {
  return String(raw)
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((part) => {
      const [rawName, rawType = 'string'] = part.split(':').map((v) => v.trim());
      const nullable = rawType.endsWith('?');
      const type = rawType.replace(/\?$/, '');
      const key = toCamelCase(rawName);
      if (!key) fail(`Invalid field "${part}"`);
      if (['id', 'createdAt', 'updatedAt'].includes(key)) fail(`"${key}" is managed by the generator.`);
      if (!TYPES.has(type)) fail(`Unsupported type "${type}" for "${key}". Supported: ${Array.from(TYPES).join(', ')}`);
      return { key, snake: toSnakeCase(rawName), type, nullable };
    });
}

const tsType = (f) => (f.type === 'number' ? 'number' : f.type === 'boolean' ? 'boolean' : 'string');

function drizzleColumn(f) {
  const nn = f.nullable ? '' : '.notNull()';
  switch (f.type) {
    case 'text': return `text('${f.snake}')${nn}`;
    case 'email': return `varchar('${f.snake}', { length: 320 })${nn}`;
    case 'phone': return `varchar('${f.snake}', { length: 32 })${nn}`;
    case 'number': return `integer('${f.snake}')${nn}`;
    case 'boolean': return `boolean('${f.snake}').notNull().default(false)`;
    case 'date': return `timestamp('${f.snake}', { withTimezone: true, mode: 'string' })${nn}`;
    case 'uuid': return `uuid('${f.snake}')${nn}`;
    default: return `varchar('${f.snake}', { length: 255 })${nn}`;
  }
}

function sqlColumn(f) {
  const nn = f.nullable ? '' : ' NOT NULL';
  switch (f.type) {
    case 'text': return `${f.snake} text${nn}`;
    case 'email': return `${f.snake} varchar(320)${nn}`;
    case 'phone': return `${f.snake} varchar(32)${nn}`;
    case 'number': return `${f.snake} integer${nn}`;
    case 'boolean': return `${f.snake} boolean NOT NULL DEFAULT false`;
    case 'date': return `${f.snake} timestamptz${nn}`;
    case 'uuid': return `${f.snake} uuid${nn}`;
    default: return `${f.snake} varchar(255)${nn}`;
  }
}

function dtoProperty(f) {
  const deco = [];
  const optional = f.nullable || f.type === 'boolean';
  if (optional) deco.push('@IsOptional()');
  const validators = [];
  if (f.type === 'email') validators.push('IsEmail');
  else if (f.type === 'number') validators.push('IsInt');
  else if (f.type === 'boolean') validators.push('IsBoolean');
  else if (f.type === 'date') validators.push('IsDateString');
  else if (f.type === 'uuid') validators.push('IsUUID');
  else validators.push('IsString');
  deco.push(`@${validators[0]}()`);
  const extra = [];
  if (['string', 'email', 'phone', 'uuid'].includes(f.type) && f.type !== 'uuid') {
    if (!optional) { deco.push('@IsNotEmpty()'); extra.push('IsNotEmpty'); }
    deco.push(`@MaxLength(${f.type === 'email' ? 320 : f.type === 'phone' ? 32 : 255})`);
    extra.push('MaxLength');
  }
  if (optional) extra.push('IsOptional');
  return { validators: [...validators, ...extra], text: `  @${optional ? 'ApiPropertyOptional' : 'ApiProperty'}()\n  ${deco.join('\n  ')}\n  ${f.key}${optional ? '?' : '!'}: ${tsType(f)};` };
}

function createDto(v) {
  const props = v.fields.map(dtoProperty);
  const validators = Array.from(new Set(props.flatMap((p) => p.validators))).sort();
  const needsOptional = v.fields.some((f) => f.nullable || f.type === 'boolean');
  return `import { ApiProperty${needsOptional ? ', ApiPropertyOptional' : ''} } from '@nestjs/swagger';
import { ${validators.join(', ')} } from 'class-validator';

export class Create${v.Model}Dto {
${props.map((p) => p.text).join('\n\n')}
}
`;
}

function entity(v) {
  const imports = new Set(['pgTable', 'timestamp', 'uuid']);
  for (const f of v.fields) {
    if (['string', 'email', 'phone'].includes(f.type)) imports.add('varchar');
    if (f.type === 'text') imports.add('text');
    if (f.type === 'number') imports.add('integer');
    if (f.type === 'boolean') imports.add('boolean');
  }
  return `import { ${Array.from(imports).sort().join(', ')} } from 'drizzle-orm/pg-core';

export const ${v.entityName} = pgTable('${v.table}', {
  id: uuid('id').primaryKey().defaultRandom(),
${v.fields.map((f) => `  ${f.key}: ${drizzleColumn(f)},`).join('\n')}
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
`;
}

function service(v) {
  const searchable = v.fields.filter((f) => ['string', 'text', 'email', 'phone'].includes(f.type));
  const fieldLines = [...v.fields, { key: 'createdAt' }].map((f) => `        ${f.key}: ${v.entityName}.${f.key},`).join('\n');
  return `import { Injectable } from '@nestjs/common';
import { TenantCrudService } from '../../core/common/crud/tenant-crud.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { ${v.entityName} } from './entities/${v.modelKey}';

@Injectable()
export class ${v.Plural}Service extends TenantCrudService<typeof ${v.entityName}> {
  constructor(tenantDb: TenantDbService) {
    super(tenantDb, ${v.entityName}, '${v.label}', {
      fields: {
${fieldLines}
      },
      searchFields: [${searchable.map((f) => `'${f.key}'`).join(', ')}],
      defaultSort: { field: 'createdAt', direction: 'desc' },
    });
  }
}
`;
}

function controller(v) {
  const perm = (a) => `'${v.moduleKey}:${v.pluralKey}:${a}'`;
  return `import { Body, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { Create${v.Model}Dto } from './dto/create-${v.modelKey}.dto';
import { Update${v.Model}Dto } from './dto/update-${v.modelKey}.dto';
import { ${v.Plural}Service } from './${v.pluralKey}.service';

@TenantModuleController('${v.moduleKey}', '${v.moduleKey}/${v.pluralKey}')
export class ${v.Plural}Controller {
  constructor(private readonly service: ${v.Plural}Service) {}

  @Get()
  @Permissions(${perm('read')})
  @ApiOkResponse({ description: 'Lists ${v.label} records with search, filters, sorting and pagination.' })
  findAll(@CurrentTenant() tenant: TenantContext, @Query() query: ListQueryDto) {
    return this.service.findAll(tenant, query);
  }

  @Post()
  @Permissions(${perm('create')})
  @ApiCreatedResponse({ description: 'Creates a ${v.label}.' })
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: Create${v.Model}Dto) {
    return this.service.createFromDto(tenant, dto);
  }

  @Get(':id')
  @Permissions(${perm('read')})
  @ApiOkResponse({ description: 'Returns a ${v.label} by id.' })
  findOne(@CurrentTenant() tenant: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(tenant, id);
  }

  @Patch(':id')
  @Permissions(${perm('update')})
  @ApiOkResponse({ description: 'Updates a ${v.label}.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Update${v.Model}Dto,
  ) {
    return this.service.updateFromDto(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions(${perm('delete')})
  @ApiOkResponse({ description: 'Deletes a ${v.label}.' })
  remove(@CurrentTenant() tenant: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.remove(tenant, id);
  }
}
`;
}

function register(v) {
  const file = path.join(v.dir, `${v.moduleKey}.module.ts`);
  let s = fs.readFileSync(file, 'utf8');
  if (s.includes(`${v.Plural}Controller`)) fail(`${v.Plural}Controller is already registered in ${v.moduleKey}.module.ts`);
  const imports = [...s.matchAll(/^import .+;$/gm)];
  const last = imports[imports.length - 1];
  const lines = `\nimport { ${v.Plural}Controller } from './${v.pluralKey}.controller';\nimport { ${v.Plural}Service } from './${v.pluralKey}.service';`;
  s = s.slice(0, last.index + last[0].length) + lines + s.slice(last.index + last[0].length);
  s = s.replace('controllers: [', `controllers: [\n    ${v.Plural}Controller,`);
  s = s.replace('providers: [', `providers: [\n    ${v.Plural}Service,`);
  fs.writeFileSync(file, s, 'utf8');
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  for (const k of ['module', 'model', 'fields']) if (!args[k] || args[k] === true) usage();
  const moduleKey = toKebabCase(args.module);
  const dir = path.join(ROOT, 'apps/api/src/modules', moduleKey);
  if (!fs.existsSync(dir)) fail(`Module "${moduleKey}" does not exist. Run: pnpm generate:module --name=${moduleKey}`);

  const modelKey = toKebabCase(args.model);
  const pluralKey = pluralizeKebab(modelKey);
  const prefix = typeof args.prefix === 'string' ? toSnakeCase(args.prefix) : toSnakeCase(moduleKey);
  const Model = toPascalCase(args.model);
  const v = {
    dir, moduleKey, modelKey, pluralKey, Model,
    Plural: toPascalCase(pluralKey),
    label: toTitleCase(args.model),
    table: `${prefix}_${toSnakeCase(pluralKey)}`,
    entityName: `${toCamelCase(prefix)}${Model}`,
    fields: parseFields(args.fields),
  };

  // Migrations are recorded by file name per tenant, so a file that has been applied anywhere must never
  // change. Default 0001_init.sql is only safe before the module ships; afterwards pass --migration=000N_name.sql.
  const migrationName = typeof args.migration === 'string' ? args.migration : '0001_init.sql';
  if (!/^\d{4}_[a-z0-9_]+\.sql$/.test(migrationName)) fail('--migration must look like 0002_add_tables.sql');
  const migration = path.join(dir, 'migrations', migrationName);
  if (migrationName === '0001_init.sql' && !fs.existsSync(migration)) fail(`${moduleKey}/migrations/0001_init.sql is missing.`);
  if (fs.existsSync(migration) && fs.readFileSync(migration, 'utf8').includes(`TABLE IF NOT EXISTS ${v.table} `)) fail(`Table ${v.table} is already in ${migrationName}.`);

  log(`Adding model "${v.label}" to module "${moduleKey}" (table ${v.table})`);
  writeFile(path.join(dir, 'entities', `${modelKey}.ts`), entity(v), { rootForLog: ROOT });
  writeFile(path.join(dir, 'dto', `create-${modelKey}.dto.ts`), createDto(v), { rootForLog: ROOT });
  writeFile(
    path.join(dir, 'dto', `update-${modelKey}.dto.ts`),
    `import { PartialType } from '@nestjs/swagger';\nimport { Create${Model}Dto } from './create-${modelKey}.dto';\n\nexport class Update${Model}Dto extends PartialType(Create${Model}Dto) {}\n`,
    { rootForLog: ROOT },
  );
  writeFile(path.join(dir, `${pluralKey}.service.ts`), service(v), { rootForLog: ROOT });
  writeFile(path.join(dir, `${pluralKey}.controller.ts`), controller(v), { rootForLog: ROOT });

  const sql = `\nCREATE TABLE IF NOT EXISTS ${v.table} (\n  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n${v.fields.map((f) => `  ${sqlColumn(f)},`).join('\n')}\n  created_at timestamptz NOT NULL DEFAULT now(),\n  updated_at timestamptz NOT NULL DEFAULT now()\n);\n`;
  fs.appendFileSync(migration, sql, 'utf8');
  ok(`appended ${v.table} to ${moduleKey}/migrations/${migrationName}`);
  register(v);
  ok(`registered ${v.Plural}Controller and ${v.Plural}Service in ${moduleKey}.module.ts`);
  note(`Route: /${moduleKey}/${pluralKey}  permissions: ${moduleKey}:${pluralKey}:read|create|update|delete`);
  note('Next: refine by hand (enums, foreign keys, money bigint + currency), add the resource to the contracts permissions, run pnpm migrate:module.');
}

main();
