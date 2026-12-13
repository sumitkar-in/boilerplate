import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { INVENTORY_FEATURE_KEY } from '@boilerplate/contracts';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import { StockVerifyService } from './stock-verify.service';
import { STOCK_VERIFY_QUEUE } from './stock-verify.types';

export type StockVerifyResult = {
  checked: number;
  mismatched: string[];
  lowStockEvents: number;
};

/** Worker-only consumer (registered in WorkerModule, never in the API process). */
@Processor(STOCK_VERIFY_QUEUE)
export class StockVerifyCronProcessor extends WorkerHost {
  private readonly logger = new Logger(StockVerifyCronProcessor.name);

  constructor(
    private readonly tenantSweep: TenantSweepService,
    private readonly featureFlags: FeatureFlagsService,
    private readonly verifier: StockVerifyService,
  ) {
    super();
  }

  async process(): Promise<StockVerifyResult> {
    const result: StockVerifyResult = {
      checked: 0,
      mismatched: [],
      lowStockEvents: 0,
    };
    const failed: string[] = [];
    for (const tenant of await this.tenantSweep.getActiveTenants()) {
      if (
        !(await this.featureFlags.isEnabled(tenant.id, INVENTORY_FEATURE_KEY))
      ) {
        continue;
      }
      try {
        const res = await this.verifier.verify({
          tenantId: tenant.id,
          schemaName: tenant.schemaName,
        });
        result.checked += 1;
        result.lowStockEvents += res.lowStockCount;
        if (res.findings.length > 0) result.mismatched.push(tenant.id);
      } catch (e) {
        this.logger.error(
          `Could not verify inventory for tenant ${tenant.id}: ${e instanceof Error ? e.message : 'unknown error'}`,
        );
        failed.push(tenant.id);
      }
    }
    this.logger.log(
      `Inventory verified: ${result.checked} tenants, ${result.mismatched.length} with mismatches, ${result.lowStockEvents} low-stock events`,
    );
    if (failed.length)
      throw new Error(
        `Could not verify inventory for ${failed.length} tenants`,
      );
    return result;
  }
}
