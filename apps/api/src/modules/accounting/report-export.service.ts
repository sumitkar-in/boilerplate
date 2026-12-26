import { BankMatchingService } from './bank-matching.service';
import { StatementLinesQueryDto } from './dto/bank-reconciliation.dto';
import type { PartySide } from '@boilerplate/contracts';
import { PartyBalanceQueryDto } from './dto/party-balance-query.dto';
import { PartyBalancesService } from './party-balances.service';
import type { RegisterSide } from '@boilerplate/contracts';
import { RegisterQueryDto } from './dto/register-query.dto';
import { REGISTER_AMOUNTS, RegistersService } from './registers.service';
import { StatementLayoutsService } from './statement-layouts.service';
import { StatementColumnsService } from './statement-columns.service';
import type { ListResponse } from '@boilerplate/contracts';
import { Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { BankAccountsService } from './bank-accounts.service';
import { VoucherListQueryDto } from './dto/voucher-list-query.dto';
import { VoucherListService } from './voucher-list.service';
import { TaxCodesService } from './tax-codes.service';
import { draftToApi, VoucherDraftsService } from './voucher-drafts.service';
import { VoucherTypesService } from './voucher-types.service';
import { AgeingService } from './ageing.service';
import { BillsService } from './bills.service';
import { CashFlowService } from './cash-flow.service';
import type { ExportCell, ExportTable } from './domain/export-table';
import { BillsQueryDto } from './dto/bills-query.dto';
import {
  AgeingQueryDto,
  BalanceSheetQueryDto,
  BalanceSheetScheduleQueryDto,
  CashFlowStatementQueryDto,
  DayBookQueryDto,
  LedgerReportQueryDto,
  ProfitLossQueryDto,
  SectionedProfitLossQueryDto,
  TrialBalanceQueryDto,
  TrialBalanceOptionsDto,
} from './dto/report-query.dto';
import {
  ACCOUNTING_CSV_LIMITS,
  type AccountingReportResource,
} from './jobs/accounting-csv.types';
import { ReportsService } from './reports.service';

type Node = {
  name: string;
  amountMinor: string;
  ledgers: Array<{ code: string; name: string; amountMinor: string }>;
  children: Node[];
};
type Row = Record<string, ExportCell>;
const INDENT = '    ';
const ROW_TITLES: Record<string, string> = {
  assets: 'Assets',
  liabilities: 'Liabilities',
  equity: 'Equity',
  liabilitiesAndEquity: 'Liabilities and equity',
  profitToDate: 'Profit to date',
  operating: 'Operating activities',
  investing: 'Investing activities',
  financing: 'Financing activities',
  profit: 'Profit',
  receipts: 'Received',
  payments: 'Paid',
  nonCash: 'Non-cash movements',
  openingCash: 'Opening cash',
  netChange: 'Net change in cash',
  closingCash: 'Closing cash',
};
type TrialColumn =
  | 'openingDebit'
  | 'openingCredit'
  | 'debit'
  | 'credit'
  | 'closingDebit'
  | 'closingCredit'
  | 'previousDebit'
  | 'previousCredit';
const SECTION_TITLES = {
  revenue: 'Revenue',
  cost_of_sales: 'Cost of sales',
  operating_expense: 'Operating expenses',
  other_income: 'Other income',
  finance_cost: 'Finance costs',
  tax: 'Tax',
} as const;

const col = (key: string, header: string) => ({ key, header });
const wide = <C extends object>(column: C) => ({ ...column, wideOnly: true });
const amount = (key: string, header: string) => ({ key, header, money: true });
const money =
  (currency: string | null) =>
  (minor: string | null | undefined): ExportCell =>
    currency && minor !== null && minor !== undefined
      ? { money: { minor, currency } }
      : null;

const period = (query: object) => {
  const q = query as { from?: string; to?: string; asOf?: string };
  const parts = [
    q.from && `From ${q.from}`,
    q.to && `To ${q.to}`,
    q.asOf && `As of ${q.asOf}`,
  ].filter(Boolean);
  return parts.length ? parts.join('  ') : 'All dates';
};

/** The query was stored from a request body, so it is validated here like one. */
async function valid<T extends object>(
  type: new () => T,
  raw: object,
): Promise<T> {
  const dto = plainToInstance(type, raw);
  const problems = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: false,
  });
  if (problems.length > 0)
    throw new Error(
      problems.flatMap((p) => Object.values(p.constraints ?? {})).join('; '),
    );
  return dto;
}

/** Reads every page of a paged report, refusing one too large to export. */
async function all<T>(
  page: (
    limit: number,
    offset: number,
  ) => Promise<Pick<ListResponse<T>, 'rows' | 'total'>>,
): Promise<T[]> {
  const { reportPageSize, maxReportRows } = ACCOUNTING_CSV_LIMITS;
  const rows: T[] = [];
  for (;;) {
    const next = await page(reportPageSize, rows.length);
    if (next.total > maxReportRows)
      throw new Error(
        `More than ${maxReportRows} rows: narrow the dates or filters`,
      );
    rows.push(...next.rows);
    if (rows.length >= next.total || next.rows.length === 0) return rows;
  }
}

/**
 * A report as a table, for CSV, Excel and PDF. It reads through the same services as the screens, with the
 * requester's branch limits.
 */
@Injectable()
export class ReportExportService {
  constructor(
    private readonly reports: ReportsService,
    private readonly layouts: StatementLayoutsService,
    private readonly columns: StatementColumnsService,
    private readonly ageing: AgeingService,
    private readonly bills: BillsService,
    private readonly cashFlow: CashFlowService,
    private readonly voucherTypes: VoucherTypesService,
    private readonly taxCodes: TaxCodesService,
    private readonly bankAccounts: BankAccountsService,
    private readonly drafts: VoucherDraftsService,
    private readonly vouchers: VoucherListService,
    private readonly registers: RegistersService,
    private readonly partyBalancesService: PartyBalancesService,
    private readonly matching: BankMatchingService,
  ) {}

  async table(
    tenant: TenantContext,
    resource: AccountingReportResource,
    query: object,
  ): Promise<ExportTable> {
    const table = await this.build(tenant, resource, query);
    return { ...table, subtitle: period(query) };
  }

  private async build(
    tenant: TenantContext,
    resource: AccountingReportResource,
    query: object,
  ): Promise<ExportTable> {
    switch (resource) {
      case 'day-book':
        return this.dayBook(tenant, await valid(DayBookQueryDto, query));
      case 'ledger':
        return this.ledger(tenant, await valid(LedgerReportQueryDto, query));
      case 'trial-balance':
        return this.trialBalance(
          tenant,
          await valid(TrialBalanceOptionsDto, query),
        );
      case 'balance-sheet-schedule':
        return this.flat(
          'Balance sheet',
          await this.layouts.balanceSheet(
            tenant,
            await valid(BalanceSheetScheduleQueryDto, query),
          ),
        );
      case 'cash-flow-statement':
        return this.flat(
          'Cash flow',
          await this.layouts.cashFlowStatement(
            tenant,
            await valid(CashFlowStatementQueryDto, query),
          ),
        );
      case 'profit-loss-sections':
        return this.sectioned(
          tenant,
          await valid(SectionedProfitLossQueryDto, query),
        );
      case 'profit-loss':
        return this.profitLoss(tenant, await valid(ProfitLossQueryDto, query));
      case 'balance-sheet':
        return this.balanceSheet(
          tenant,
          await valid(BalanceSheetQueryDto, query),
        );
      case 'cash-flow':
        return this.cash(tenant, await valid(TrialBalanceQueryDto, query));
      case 'ageing':
        return this.aged(tenant, await valid(AgeingQueryDto, query));
      case 'bills':
        return this.billList(tenant, await valid(BillsQueryDto, query));
      case 'voucher-types':
        return this.list(
          'Voucher types',
          await valid(ListQueryDto, query),
          (q) => this.voucherTypes.findAll(tenant, q),
          { code: 'Code', name: 'Name', kind: 'Kind', isActive: 'Active' },
        );
      case 'tax-codes':
        return this.list(
          'Tax codes',
          await valid(ListQueryDto, query),
          (q) => this.taxCodes.findAll(tenant, q),
          {
            code: 'Code',
            name: 'Name',
            kind: 'Kind',
            rateClass: 'Rate class',
            isActive: 'Active',
          },
        );
      case 'bank-accounts':
        return this.list(
          'Bank accounts',
          await valid(ListQueryDto, query),
          (q) => this.bankAccounts.findAll(tenant, q),
          {
            code: 'Code',
            name: 'Name',
            accountType: 'Type',
            bankName: 'Bank',
            ifsc: 'IFSC',
            accountLast4: 'Account ends',
          },
        );
      case 'register-sales':
        return this.register(
          tenant,
          'sales',
          await valid(RegisterQueryDto, query),
        );
      case 'register-purchase':
        return this.register(
          tenant,
          'purchase',
          await valid(RegisterQueryDto, query),
        );
      case 'receivables':
      case 'payables':
        return this.partyBalances(
          tenant,
          resource === 'receivables' ? 'receivable' : 'payable',
          await valid(PartyBalanceQueryDto, query),
        );
      case 'receivable-bills':
      case 'payable-bills':
        return this.partyBills(
          tenant,
          resource === 'receivable-bills' ? 'receivable' : 'payable',
          await valid(PartyBalanceQueryDto, query),
        );
      case 'statement-lines':
        return this.statementLines(
          tenant,
          await valid(StatementLinesQueryDto, query),
        );
      case 'voucher-list':
        return this.voucherList(
          tenant,
          await valid(VoucherListQueryDto, query),
        );
      case 'voucher-drafts':
        return this.draftList(tenant, await valid(ListQueryDto, query));
    }
  }

  private async dayBook(
    tenant: TenantContext,
    q: DayBookQueryDto,
  ): Promise<ExportTable> {
    let currency: string | null = null;
    let totalMinor = '0';
    const rows = await all(async (limit, offset) => {
      const page = await this.reports.dayBook(tenant, { ...q, limit, offset });
      currency = page.currency;
      totalMinor = page.rangeTotalMinor;
      return page;
    });
    const m = money(currency);
    return {
      title: 'Day book',
      columns: [
        col('date', 'Date'),
        col('number', 'Number'),
        col('type', 'Type'),
        col('narration', 'Narration'),
        amount('total', 'Amount'),
      ],
      rows: [
        ...rows.map((r) => ({
          date: r.voucherDate,
          number: r.number,
          type: r.voucherTypeName,
          narration: r.narration,
          total: m(r.totalMinor),
        })),
        { narration: 'Total', total: m(totalMinor) },
      ],
    };
  }

  private async ledger(
    tenant: TenantContext,
    q: LedgerReportQueryDto,
  ): Promise<ExportTable> {
    let head!: Awaited<ReturnType<ReportsService['ledger']>>;
    const rows = await all(async (limit, offset) => {
      head = await this.reports.ledger(tenant, { ...q, limit, offset });
      return head;
    });
    const m = money(head.currency);
    const balance = (b: { minor: string; side: string }) => ({
      balance: m(b.minor),
      side: b.side,
    });
    const filtered = !!(q.kind || q.find || q.side || q.reversed === 'hide');
    return {
      title: `Ledger ${head.ledger.code} ${head.ledger.name}`,
      columns: [
        col('date', 'Date'),
        col('number', 'Number'),
        col('narration', 'Particulars'),
        col('counter', 'Other accounts'),
        col('reference', 'Reference'),
        amount('debit', 'Debit'),
        amount('credit', 'Credit'),
        amount('balance', 'Balance'),
        col('side', 'Dr/Cr'),
      ],
      rows: [
        { narration: 'Opening balance', ...balance(head.opening) },
        ...rows.map((r) => ({
          date: r.voucherDate,
          number: r.number,
          narration: r.narration,
          counter: r.counter,
          reference: r.reference,
          debit: m(r.debitMinor),
          credit: m(r.creditMinor),
          ...balance(r.balance),
        })),
        // The closing row is of the whole period, so a filtered file also totals what it lists.
        ...(filtered
          ? [
              {
                narration: 'Listed lines',
                debit: m(head.matchedDebitMinor),
                credit: m(head.matchedCreditMinor),
              },
            ]
          : []),
        {
          narration: 'Closing balance',
          debit: m(head.periodDebitMinor),
          credit: m(head.periodCreditMinor),
          ...balance(head.closing),
        },
      ],
    };
  }

  private flat(
    title: string,
    r: Awaited<ReturnType<StatementLayoutsService['balanceSheet']>>,
  ): ExportTable {
    const m = money(r.currency);
    const label = (row: (typeof r.rows)[number]) => {
      const fixed = row.key ? (ROW_TITLES[row.key] ?? row.key) : '';
      if (row.kind === 'total') return `Total ${fixed.toLowerCase()}`;
      if (row.kind === 'heading') return fixed;
      return `${INDENT}${[fixed, row.name].filter(Boolean).join(': ')}`;
    };
    return {
      title,
      columns: [
        col('name', 'Account'),
        ...r.columns.map((c, i) =>
          amount(
            `c${i}`,
            [c.from, c.to].filter(Boolean).join(' to ') || 'Amount',
          ),
        ),
      ],
      rows: r.rows.map((row) => ({
        name: label(row),
        ...Object.fromEntries(
          (row.amountsMinor ?? []).map((v, i) => [`c${i}`, m(v)]),
        ),
      })),
    };
  }

  private async sectioned(
    tenant: TenantContext,
    q: SectionedProfitLossQueryDto,
  ): Promise<ExportTable> {
    const r = await this.columns.profitLoss(tenant, q);
    const m = money(r.currency);
    const values = (list: string[]) =>
      Object.fromEntries(list.map((v, i) => [`c${i}`, m(v)]));
    const total = (name: string, list: string[]) => ({ name, ...values(list) });
    const [revenue, cost, operating, other, finance, tax] = r.sections.map(
      (s) => [
        { name: SECTION_TITLES[s.key as keyof typeof SECTION_TITLES] },
        ...s.lines.map((l) => ({
          name: `${INDENT}${l.code} ${l.name}`,
          ...values(l.amountsMinor),
        })),
        total(
          `Total ${SECTION_TITLES[s.key as keyof typeof SECTION_TITLES].toLowerCase()}`,
          s.totalsMinor,
        ),
      ],
    );
    return {
      title: 'Profit and loss',
      columns: [
        col('name', 'Account'),
        ...r.columns.map((c, i) =>
          amount(
            `c${i}`,
            c.from || c.to ? `${c.from ?? ''} to ${c.to ?? ''}` : 'Amount',
          ),
        ),
      ],
      rows: [
        ...revenue,
        ...cost,
        total('Gross profit', r.grossProfitMinor),
        ...operating,
        total('Operating profit', r.operatingProfitMinor),
        ...other,
        ...finance,
        total('Profit before tax', r.profitBeforeTaxMinor),
        ...tax,
        total('Net profit', r.netProfitMinor),
      ],
    };
  }

  private async trialBalance(
    tenant: TenantContext,
    q: TrialBalanceOptionsDto,
  ): Promise<ExportTable> {
    const report = await this.reports.trialBalance(tenant, q);
    const m = money(report.currency);
    const keys: Array<[TrialColumn, string]> = [
      ['openingDebit', 'Opening debit'],
      ['openingCredit', 'Opening credit'],
      ['debit', 'Debit'],
      ['credit', 'Credit'],
      ['closingDebit', 'Closing debit'],
      ['closingCredit', 'Closing credit'],
    ];
    if (q.compare)
      keys.push(
        ['previousDebit', 'Previous year debit'],
        ['previousCredit', 'Previous year credit'],
      );
    const amounts = (r: Partial<Record<`${TrialColumn}Minor`, string>>) =>
      Object.fromEntries(keys.map(([k]) => [k, m(r[`${k}Minor`])]));
    return {
      title: 'Trial balance',
      columns: [
        col('code', 'Code'),
        col('name', 'Account'),
        ...keys.map(([k, header]) => amount(k, header)),
      ],
      rows: [
        ...report.rows.map((r) => ({
          code: r.code,
          name: r.name,
          ...amounts(r),
        })),
        { name: 'Total', ...amounts(report.totals) },
      ],
    };
  }

  private async profitLoss(tenant: TenantContext, q: ProfitLossQueryDto) {
    const r = await this.reports.profitLoss(tenant, q);
    const m = money(r.currency);
    return this.statement('Profit and loss', [
      ...this.section('Income', r.income, m),
      ...this.section('Expense', r.expense, m),
      { name: 'Profit', amount: m(r.profitMinor) },
    ]);
  }

  private async balanceSheet(tenant: TenantContext, q: BalanceSheetQueryDto) {
    const r = await this.reports.balanceSheet(tenant, q);
    const m = money(r.currency);
    return this.statement('Balance sheet', [
      ...this.section('Assets', r.assets, m),
      ...this.section('Liabilities', r.liabilities, m),
      ...this.section('Equity', r.equity, m),
      { name: 'Profit to date', amount: m(r.profitToDateMinor) },
      {
        name: 'Total liabilities and equity',
        amount: m(r.liabilitiesAndEquityMinor),
      },
    ]);
  }

  private async cash(tenant: TenantContext, q: TrialBalanceQueryDto) {
    const r = await this.cashFlow.report(tenant, q);
    const m = money(r.currency);
    const part = (title: string, s: typeof r.operating): Row[] => [
      { name: title, amount: m(s.totalMinor) },
      ...s.lines.map((l) => ({
        name: `${INDENT}${l.code} ${l.name}`,
        amount: m(l.amountMinor),
      })),
    ];
    return this.statement('Cash flow', [
      { name: 'Profit', amount: m(r.profitMinor) },
      ...part('Operating activities', r.operating),
      ...part('Investing activities', r.investing),
      ...part('Financing activities', r.financing),
      { name: 'Opening cash', amount: m(r.openingCashMinor) },
      { name: 'Net change', amount: m(r.netChangeMinor) },
      { name: 'Closing cash', amount: m(r.closingCashMinor) },
    ]);
  }

  private async aged(
    tenant: TenantContext,
    q: AgeingQueryDto,
  ): Promise<ExportTable> {
    const r = await this.ageing.ageing(tenant, q);
    const m = money(r.currency);
    const buckets = (values: string[]) =>
      Object.fromEntries(values.map((v, i) => [`b${i}`, m(v)]));
    return {
      title: `Ageing (${r.direction}) as of ${r.asOf}`,
      columns: [
        col('code', 'Code'),
        col('name', 'Party'),
        ...r.buckets.map((b, i) => amount(`b${i}`, b)),
        amount('total', 'Total'),
      ],
      rows: [
        ...r.rows.map((row) => ({
          code: row.partyCode,
          name: row.partyName,
          ...buckets(row.bucketsMinor),
          total: m(row.totalMinor),
        })),
        { name: 'Total', ...buckets(r.totalsMinor), total: m(r.totalMinor) },
      ],
    };
  }

  private async billList(
    tenant: TenantContext,
    q: BillsQueryDto,
  ): Promise<ExportTable> {
    const rows = await all((limit, offset) =>
      this.bills.list(tenant, { ...q, limit, offset }),
    );
    return {
      title: 'Bills',
      columns: [
        col('billNo', 'Bill number'),
        col('billDate', 'Bill date'),
        col('dueDate', 'Due date'),
        col('party', 'Party'),
        col('direction', 'Direction'),
        amount('amount', 'Amount'),
        amount('allocated', 'Settled'),
        amount('outstanding', 'Outstanding'),
        col('status', 'Status'),
      ],
      rows: rows.map((raw) => {
        const b = raw as typeof raw & Record<string, string>;
        const m = money(b.currency);
        return {
          billNo: b.billNo,
          billDate: b.billDate,
          dueDate: b.dueDate,
          party: b.partyName,
          direction: b.direction,
          amount: m(b.amountMinor),
          allocated: m(b.allocatedMinor),
          outstanding: m(b.outstandingMinor),
          status: b.status,
        };
      }),
    };
  }

  /** A list as its screen reads it, with only the named fields written. */
  private async list(
    title: string,
    q: ListQueryDto,
    page: (
      q: ListQueryDto,
    ) => Promise<Pick<ListResponse<unknown>, 'rows' | 'total'>>,
    fields: Record<string, string>,
  ): Promise<ExportTable> {
    const rows = await all((limit, offset) => page({ ...q, limit, offset }));
    return {
      title,
      columns: Object.entries(fields).map(([key, header]) => col(key, header)),
      rows: rows.map((row) =>
        Object.fromEntries(
          Object.keys(fields).map((key) => {
            const value = (row as Record<string, unknown>)[key];
            if (typeof value === 'boolean') return [key, value ? 'Yes' : 'No'];
            return [key, typeof value === 'string' ? value : null];
          }),
        ),
      ),
    };
  }

  private async register(
    tenant: TenantContext,
    side: RegisterSide,
    q: RegisterQueryDto,
  ): Promise<ExportTable> {
    let totals: Partial<Record<string, string>> = {};
    const rows = await all(async (limit, offset) => {
      const page = await this.registers.list(tenant, side, {
        ...q,
        limit,
        offset,
      });
      totals = page.totals;
      return page;
    });
    const purchase = side === 'purchase';
    const amounts = (
      of: Partial<Record<(typeof REGISTER_AMOUNTS)[number], string | null>>,
      currency: string | null,
    ) =>
      Object.fromEntries(
        REGISTER_AMOUNTS.map((a) => [a, money(currency)(of[a])]),
      );
    const currency = rows[0]?.currency ?? null;
    return {
      title: purchase ? 'Purchase register' : 'Sales register',
      columns: [
        col('date', 'Date'),
        col('number', 'Voucher'),
        col('documentNo', purchase ? 'Bill number' : 'Invoice number'),
        wide(col('reference', 'Reference')),
        wide(col('kind', 'Type')),
        col('partyName', purchase ? 'Supplier' : 'Customer'),
        wide(col('buyerGstin', 'GSTIN')),
        wide(col('placeOfSupply', 'Place of supply')),
        amount('value', 'Value'),
        amount('cgst', 'CGST'),
        amount('sgst', 'SGST'),
        amount('igst', 'IGST'),
        wide(amount('cess', 'Cess')),
        wide(amount('otherTax', 'Other tax')),
        amount('total', 'Total'),
        wide(amount('paid', 'Paid')),
        amount('outstanding', 'Outstanding'),
        wide(col('dueDate', 'Due date')),
        ...(purchase
          ? [
              wide(col('itc', 'Input credit')),
              wide(col('receipt', 'Goods receipt')),
            ]
          : []),
        wide(col('status', 'Status')),
      ],
      rows: [
        ...rows.map((r): Row => ({
          date: r.date,
          number: r.number,
          documentNo: r.documentNo,
          reference: r.reference,
          kind: r.kind,
          partyName: r.partyName,
          buyerGstin: r.buyerGstin,
          placeOfSupply: r.placeOfSupply,
          ...amounts(r, r.currency),
          dueDate: r.dueDate,
          itc: r.itc,
          receipt: r.receipt
            ? [r.receipt.status, ...r.receipt.receipts].join(' ')
            : null,
          status: r.status,
        })),
        { partyName: 'Total', ...amounts(totals, currency) },
      ],
    };
  }

  private async partyBalances(
    tenant: TenantContext,
    side: PartySide,
    q: PartyBalanceQueryDto,
  ): Promise<ExportTable> {
    let currency: string | null = null;
    let totals: Record<string, string> = {};
    let asOf = q.asOf;
    const rows = await all(async (limit, offset) => {
      const page = await this.partyBalancesService.parties(tenant, side, {
        ...q,
        limit,
        offset,
      });
      totals = page.totals;
      currency = page.currency;
      asOf = page.asOf;
      return page;
    });
    const keys = [
      ['bills', 'Open bills'],
      ['overdue', 'Overdue'],
      ['unapplied', 'Unapplied'],
      ['other', 'Other'],
      ['balance', 'Balance'],
    ] as const;
    const amounts = (of: Partial<Record<string, string | null>>) =>
      Object.fromEntries(keys.map(([k]) => [k, money(currency)(of[k])]));
    return {
      title: side === 'receivable' ? 'Receivables' : 'Payables',
      subtitle: `As of ${asOf}`,
      columns: [
        col('partyCode', 'Code'),
        col('partyName', 'Name'),
        ...keys.map(([k, title]) => amount(k, title)),
        col('oldestDueDate', 'Oldest due'),
      ],
      rows: [
        ...rows.map((r): Row => ({
          partyCode: r.partyCode,
          partyName: r.partyName,
          oldestDueDate: r.oldestDueDate,
          ...amounts(r),
        })),
        { partyName: 'Total', ...amounts(totals) },
      ],
    };
  }

  private async statementLines(
    tenant: TenantContext,
    q: StatementLinesQueryDto,
  ): Promise<ExportTable> {
    const rows = await all((limit, offset) =>
      this.matching.lines(tenant, { ...q, limit, offset }),
    );
    const { currency } = await this.bankAccounts.findOne(
      tenant,
      q.bankAccountId,
    );
    return {
      title: 'Statement lines',
      subtitle: q.status ?? 'all',
      columns: [
        col('lineDate', 'Date'),
        col('description', 'Description'),
        col('reference', 'Reference'),
        amount('amount', 'Amount'),
      ],
      rows: rows.map((r) => ({
        lineDate: r.lineDate,
        description: r.description,
        reference: r.reference,
        amount: money(currency)(r.amountMinor),
      })),
    };
  }

  private async partyBills(
    tenant: TenantContext,
    side: PartySide,
    q: PartyBalanceQueryDto,
  ): Promise<ExportTable> {
    let asOf = q.asOf;
    const rows = await all(async (limit, offset) => {
      const page = await this.partyBalancesService.bills(tenant, side, {
        ...q,
        limit,
        offset,
      });
      asOf = page.asOf;
      return page;
    });
    return {
      title: side === 'receivable' ? 'Open invoices' : 'Open supplier bills',
      subtitle: `As of ${asOf}`,
      columns: [
        col('partyName', 'Name'),
        col('billNo', 'Number'),
        col('billDate', 'Date'),
        col('dueDate', 'Due'),
        col('overdueDays', 'Days overdue'),
        col('bucket', 'Bucket'),
        amount('amount', 'Amount'),
        amount('outstanding', 'Outstanding'),
        ...(q.compareTo ? [amount('compared', `As of ${q.compareTo}`)] : []),
      ],
      rows: rows.map((r): Row => ({
        partyName: r.partyName,
        billNo: r.billNo,
        billDate: r.billDate,
        dueDate: r.dueDate,
        overdueDays: String(r.overdueDays),
        bucket: r.bucket,
        amount: money(r.currency)(r.amount),
        outstanding: money(r.currency)(r.outstanding),
        compared: money(r.currency)(r.compared),
      })),
    };
  }

  private async voucherList(
    tenant: TenantContext,
    q: VoucherListQueryDto,
  ): Promise<ExportTable> {
    const rows = await all((limit, offset) =>
      this.vouchers.list(tenant, { ...q, limit, offset }),
    );
    return {
      title: 'Vouchers',
      columns: [
        col('date', 'Date'),
        col('number', 'Number'),
        col('reference', 'Reference'),
        col('kind', 'Type'),
        col('status', 'Status'),
        col('narration', 'Narration'),
        amount('total', 'Amount'),
      ],
      rows: rows.map((v) => ({
        date: v.voucherDate,
        number: v.number,
        reference: v.reference,
        kind: v.kind,
        status: v.status,
        narration: v.narration,
        total: money(v.currency)(v.totalMinor),
      })),
    };
  }

  private async draftList(
    tenant: TenantContext,
    q: ListQueryDto,
  ): Promise<ExportTable> {
    const rows = await all((limit, offset) =>
      this.drafts.findAll(tenant, { ...q, limit, offset }),
    );
    return {
      title: 'Voucher drafts',
      columns: [
        col('date', 'Date'),
        col('kind', 'Type'),
        col('status', 'Status'),
        col('narration', 'Narration'),
        amount('total', 'Amount'),
      ],
      rows: (rows as unknown as Array<ReturnType<typeof draftToApi>>).map(
        (d) => ({
          date: d.voucherDate,
          kind: d.kind,
          status: d.status,
          narration: d.payload?.narration ?? null,
          total: money(d.currency)(d.totalMinor),
        }),
      ),
    };
  }

  private section(
    title: string,
    s: { totalMinor: string; groups: unknown[] },
    m: ReturnType<typeof money>,
  ): Row[] {
    const rows: Row[] = [{ name: title, amount: m(s.totalMinor) }];
    const walk = (nodes: Node[], depth: number) => {
      for (const n of nodes) {
        rows.push({
          name: INDENT.repeat(depth) + n.name,
          amount: m(n.amountMinor),
        });
        for (const l of n.ledgers)
          rows.push({
            name: `${INDENT.repeat(depth + 1)}${l.code} ${l.name}`,
            amount: m(l.amountMinor),
          });
        walk(n.children, depth + 1);
      }
    };
    walk(s.groups as Node[], 1);
    return rows;
  }

  private statement(title: string, rows: Row[]): ExportTable {
    return {
      title,
      columns: [col('name', 'Particulars'), amount('amount', 'Amount')],
      rows,
    };
  }
}
