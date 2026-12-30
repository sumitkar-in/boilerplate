import { Injectable, Logger } from '@nestjs/common';
import { PARTY_CONTROL_KINDS } from '@boilerplate/contracts';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { AuditLogService } from '../../core/common/audit-log.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import {
  controlMismatches,
  type Finding,
  type VerifyCheck,
} from './domain/verify';
import { acGroup } from './entities/group';
import { acLedger } from './entities/ledger';
import { acParty } from './entities/party';
import { acPartySettings } from './entities/settings-maps';
import { acVoucherLine } from './entities/voucher';

export const VERIFY_FAILED_ACTION = 'accounting.verifier.failed';

/** Each query returns the ids at fault; an empty result is a pass. */
const QUERIES: Array<[VerifyCheck, ReturnType<typeof sql>]> = [
  [
    'trial-balance',
    sql`SELECT 'all-vouchers' AS id FROM ac_voucher_lines
        HAVING coalesce(sum(debit_minor), 0) <> coalesce(sum(credit_minor), 0)`,
  ],
  [
    'voucher',
    sql`SELECT v.id::text AS id FROM ac_vouchers v LEFT JOIN ac_voucher_lines l ON l.voucher_id = v.id
        GROUP BY v.id
        HAVING coalesce(sum(l.debit_minor), 0) <> coalesce(sum(l.credit_minor), 0)
            OR coalesce(sum(l.debit_minor), 0) <> v.total_minor`,
  ],
  [
    'bill',
    sql`SELECT b.id::text AS id FROM ac_bills b
        JOIN ac_parties p ON p.id = b.party_id
        LEFT JOIN ac_voucher_lines l ON l.voucher_id = b.voucher_id AND l.line_no = b.line_no
        WHERE l.voucher_id IS NULL
           OR l.currency <> b.currency
           OR CASE b.direction
                WHEN 'receivable' THEN l.ledger_id IS DISTINCT FROM p.receivable_ledger_id OR l.debit_minor <> b.amount_minor
                ELSE l.ledger_id IS DISTINCT FROM p.payable_ledger_id OR l.credit_minor <> b.amount_minor
              END`,
  ],
  [
    'allocation',
    sql`SELECT b.id::text AS id FROM ac_bills b
        WHERE ac_net_allocated_to_bill(b.id) NOT BETWEEN 0 AND b.amount_minor
        UNION ALL
        SELECT l.voucher_id::text || ':' || l.line_no FROM ac_voucher_lines l
        WHERE ac_net_allocated_from_line(l.voucher_id, l.line_no) NOT BETWEEN 0 AND l.debit_minor + l.credit_minor`,
  ],
  [
    // The tax a voucher's returns are built from is the tax on its ledgers.
    'tax',
    sql`SELECT DISTINCT t.voucher_id::text AS id FROM (
          SELECT voucher_id, ledger_id, sum(amount_minor) AS tax FROM ac_tax_lines GROUP BY voucher_id, ledger_id
        ) t
        LEFT JOIN (
          SELECT voucher_id, ledger_id, abs(sum(debit_minor - credit_minor)) AS posted
          FROM ac_voucher_lines GROUP BY voucher_id, ledger_id
        ) l ON l.voucher_id = t.voucher_id AND l.ledger_id = t.ledger_id
        WHERE t.tax <> coalesce(l.posted, 0)`,
  ],
];

/** Recomputes one tenant's books and raises an alert for anything that does not add up. Reads only. */
@Injectable()
export class LedgerVerifyService {
  private readonly logger = new Logger(LedgerVerifyService.name);

  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly audit: AuditLogService,
  ) {}

  async verify(tenant: {
    tenantId: string;
    schemaName: string;
  }): Promise<Finding[]> {
    const findings = await this.tenantDb.withTenantDb(tenant, (db) =>
      // One snapshot, so a voucher posted while this runs cannot look like a mismatch.
      db.transaction(
        async (tx) => {
          const found: Finding[] = [];
          for (const [check, query] of QUERIES) {
            const { rows } = await tx.execute(query);
            if (rows.length)
              found.push({ check, ids: rows.map((r) => String(r.id)) });
          }
          return [...found, ...(await this.controls(tx))];
        },
        { isolationLevel: 'repeatable read', accessMode: 'read only' },
      ),
    );
    if (findings.length) {
      this.logger.error(
        `Books do not reconcile for tenant ${tenant.tenantId}: ${JSON.stringify(findings)}`,
      );
      await this.audit.log({
        tenantId: tenant.tenantId,
        action: VERIFY_FAILED_ACTION,
        metadata: { findings },
      });
    }
    return findings;
  }

  private async controls(tx: NodePgDatabase): Promise<Finding[]> {
    const maps = await tx.select().from(acPartySettings);
    if (maps.length === 0) return [];
    const parties = await tx.select().from(acParty);
    const groups = await tx.select().from(acGroup);
    const balances = await tx
      .select({
        ledgerId: acLedger.id,
        groupId: acLedger.groupId,
        net: sql<string>`coalesce(sum(${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor}), 0)`,
      })
      .from(acLedger)
      .leftJoin(acVoucherLine, sql`${acVoucherLine.ledgerId} = ${acLedger.id}`)
      .groupBy(acLedger.id);
    const controls = PARTY_CONTROL_KINDS.flatMap((kind) => {
      const map = maps.find((m) => m.kind === kind);
      if (!map) return [];
      const ids = parties.map((p) =>
        kind === 'receivable' ? p.receivableLedgerId : p.payableLedgerId,
      );
      return [
        {
          kind,
          groupId: map.controlGroupId,
          partyLedgerIds: new Set(ids.filter((id): id is string => !!id)),
        },
      ];
    });
    return controlMismatches(
      controls,
      groups,
      balances.map((b) => ({ ...b, net: BigInt(b.net) })),
    );
  }
}
