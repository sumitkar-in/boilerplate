import {
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AiService } from '../../core/ai/ai.service';
import { reportConfig } from '../../core/config/report.config';
import type { ReportConfig } from '../../core/config/report.config';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  onlyKnownNumbers,
  readQuery,
  reportPrompt,
  reportSchema,
} from './domain/ai-report';
import type { AskReportDto } from './dto/ai.dto';
import { REPORT_GROUPS, ReportQueryDto } from './dto/report.dto';
import { ReportTablesService, type Table } from './report-tables.service';

const DAY_MS = 86_400_000;
const PERIOD_DAYS = 30;
const TOP = 5;
const day = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Questions answered by the ordinary reports, with the reader's own rights and branches. */
@Injectable()
export class AiReportsService {
  constructor(
    private readonly ai: AiService,
    private readonly tables: ReportTablesService,
    @Inject(reportConfig.KEY) private readonly limits: ReportConfig,
  ) {}

  async ask(tenant: TenantContext, dto: AskReportDto) {
    const text = await this.ai.complete(tenant, {
      system: reportPrompt(REPORT_GROUPS, dto.date),
      prompt: dto.question,
      format: reportSchema(REPORT_GROUPS),
    });
    const read = readQuery(
      text,
      REPORT_GROUPS,
      this.limits.maxGroups,
      dto.date,
    );
    const query = read && plainToInstance(ReportQueryDto, read);
    if (!query || (await validate(query)).length > 0)
      throw new UnprocessableEntityException(
        'That could not be turned into a report. Say what to show and for which dates.',
      );
    return { query: read, table: await this.tables.table(tenant, query) };
  }

  /** The last 30 days against the 30 before, worked out from the sales report. */
  async summary(tenant: TenantContext, date: string) {
    const end = Date.parse(date);
    const period = (offset: number) => ({
      from: day(end - (offset + PERIOD_DAYS - 1) * DAY_MS),
      to: day(end - offset * DAY_MS),
    });
    const sales = (p: { from: string; to: string }, groupBy: string) =>
      this.tables.table(tenant, { kind: 'sales', groupBy, ...p });
    const [now, before, products] = [
      await sales(period(0), 'month'),
      await sales(period(PERIOD_DAYS), 'month'),
      await sales(period(0), 'product'),
    ];
    const figure = (t: Table, key: string) => String(t.totals[key] ?? 0);
    const top = products.rows
      .map((r) => ({ name: String(r.product), netMinor: String(r.net) }))
      .sort((a, b) => (BigInt(b.netMinor) > BigInt(a.netMinor) ? 1 : -1))
      .slice(0, TOP);
    return {
      days: PERIOD_DAYS,
      currency: now.currency,
      current: {
        netMinor: figure(now, 'net'),
        bills: figure(now, 'documents'),
      },
      previous: {
        netMinor: figure(before, 'net'),
        bills: figure(before, 'documents'),
      },
      top,
      aiEnabled: this.ai.enabled,
    };
  }

  /** The summary in sentences. A text that carries any number of its own is thrown away. */
  async words(
    tenant: TenantContext,
    date: string,
    exponent: (c: string) => number,
  ) {
    const s = await this.summary(tenant, date);
    const places = exponent(s.currency);
    const money = (minor: string) =>
      (Number(minor) / 10 ** places).toFixed(places);
    const facts = [
      `Last ${s.days} days: net sales ${money(s.current.netMinor)} ${s.currency} from ${s.current.bills} bills.`,
      `The ${s.days} days before: net sales ${money(s.previous.netMinor)} ${s.currency} from ${s.previous.bills} bills.`,
      ...s.top.map((p) => `Top product: ${p.name}, ${money(p.netMinor)}.`),
    ].join('\n');
    const text = await this.ai.complete(tenant, {
      system:
        'Write at most three short sentences for a shop owner about these sales facts. Use only the numbers given, never calculate new ones.',
      prompt: facts,
    });
    return { text: onlyKnownNumbers(text, facts) ? text.trim() : null };
  }
}
