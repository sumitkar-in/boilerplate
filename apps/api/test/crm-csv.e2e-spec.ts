import { Pool } from 'pg';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { EventsService } from '../src/core/events/events.service';
import { AccountsService } from '../src/modules/crm/accounts.service';
import { ContactsService } from '../src/modules/crm/contacts.service';
import { DealsService } from '../src/modules/crm/deals.service';
import { CrmCsvProcessor } from '../src/modules/crm/jobs/crm-csv.processor';
import type {
  CrmCsvExportResult,
  CrmCsvImportResult,
} from '../src/modules/crm/jobs/crm-csv.types';
import { LeadsService } from '../src/modules/crm/leads.service';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

/** The worker-side CSV logic against real Postgres, with storage stubbed. */
describe('CRM CSV processor (Postgres)', () => {
  let tenant: TestTenant;
  let pool: Pool;
  let processor: CrmCsvProcessor;
  let leads: LeadsService;
  const uploaded: Array<{ path: string; content: Buffer }> = [];
  const job = (name: string, data: object) =>
    ({
      name,
      id: '1',
      data: {
        tenant: {
          tenantId: tenant.tenantId,
          tenantSlug: tenant.slug,
          schemaName: tenant.schemaName,
          userId: '00000000-0000-4000-8000-000000000001',
        },
        ...data,
      },
      updateProgress: jest.fn(),
    }) as never;

  beforeAll(async () => {
    tenant = await provisionTestTenant({ features: ['crm'] });
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const tdb = new TenantDbService(pool);
    const deals = new DealsService(tdb);
    leads = new LeadsService(tdb, new EventsService(), deals);
    const storage = {
      uploadFile: (a: { path: string; content: Buffer }) => {
        uploaded.push(a);
        return Promise.resolve({ key: a.path });
      },
    };
    processor = new CrmCsvProcessor(
      new AccountsService(tdb),
      new ContactsService(tdb),
      leads,
      deals,
      storage as never,
    );
  });
  afterAll(async () => {
    await pool.end();
    await teardownTestTenant(tenant);
  });

  it('imports valid rows, skips invalid ones with line numbers, ignores unknown columns', async () => {
    const csv = [
      'Name,Email,Status,Nonsense',
      'Valid One,one@example.test,new,x',
      'Bad Email,not-an-email,new,x',
      ',missing@example.test,new,x',
      'Bad Status,s@example.test,converted,x',
      'Valid Two,,qualified,x',
    ].join('\n');
    const result = (await processor.process(
      job('import', { resource: 'leads', csv }),
    )) as CrmCsvImportResult;
    expect(result).toMatchObject({ rowsRead: 5, created: 2, skipped: 3 });
    expect(result.errors.map((e) => e.line)).toEqual([3, 4, 5]);
  });

  it('exports with formula-injection protection and a BOM', async () => {
    await processor.process(
      job('import', {
        resource: 'accounts',
        csv: 'name\n=HYPERLINK("http://evil")',
      }),
    );
    const res = (await processor.process(
      job('export', { resource: 'accounts', query: {} }),
    )) as CrmCsvExportResult;
    expect(res.rowCount).toBe(1);
    const text = uploaded.at(-1)!.content.toString('utf8');
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(text).toContain("'=HYPERLINK");
    expect(text).not.toMatch(/(^|,)=HYPERLINK/m);
  });

  it('rejects unknown jobs and header-less files', async () => {
    await expect(processor.process(job('nope', {}))).rejects.toThrow(
      'Unknown job',
    );
    await expect(
      processor.process(
        job('import', { resource: 'leads', csv: 'foo,bar\n1,2' }),
      ),
    ).rejects.toThrow('No recognised columns');
  });
});
