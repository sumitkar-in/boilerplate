import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import { LedgerVerifyService } from '../ledger-verify.service';
import { LEDGER_VERIFY_QUEUE } from './ledger-verify.types';

export type LedgerVerifyResult = {
  checked: number;
  mismatched: string[];
};

/** Worker-only consumer (registered in WorkerModule, never in the API process). */
@Processor(LEDGER_VERIFY_QUEUE)
export class LedgerVerifyCronProcessor extends WorkerHost {
  private readonly logger = new Logger(LedgerVerifyCronProcessor.name);

  constructor(
    private readonly tenantSweep: TenantSweepService,
    private readonly featureFlags: FeatureFlagsService,
    private readonly verifier: LedgerVerifyService,
  ) {
    super();
  }

  /** One tenant failing to verify does not stop the others; the job then fails so it is noticed. */
  async process(): Promise<LedgerVerifyResult> {
    const result: LedgerVerifyResult = { checked: 0, mismatched: [] };
    const failed: string[] = [];
    for (const tenant of await this.tenantSweep.getActiveTenants()) {
      if (!(await this.featureFlags.isEnabled(tenant.id, 'accounting')))
        continue;
      try {
        const findings = await this.verifier.verify({
          tenantId: tenant.id,
          schemaName: tenant.schemaName,
        });
        result.checked += 1;
        if (findings.length) result.mismatched.push(tenant.id);
      } catch (e) {
        this.logger.error(
          `Could not verify tenant ${tenant.id}: ${e instanceof Error ? e.message : 'unknown error'}`,
        );
        failed.push(tenant.id);
      }
    }
    this.logger.log(
      `Books verified: ${result.checked} tenants, ${result.mismatched.length} with mismatches`,
    );
    if (failed.length)
      throw new Error(`Could not verify ${failed.length} tenants`);
    return result;
  }
}
