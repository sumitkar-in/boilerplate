import { Injectable, OnModuleInit } from '@nestjs/common';
import { prSettings } from './entities/payroll';
import { PostingSources } from '../accounting';

/** Tells accounting's integration page what this module still needs before it can post. */
@Injectable()
export class PayrollPostingSource implements OnModuleInit {
  constructor(private readonly sources: PostingSources) {}

  onModuleInit() {
    this.sources.register({
      moduleKey: 'payroll',
      missing: async (db) => {
        const [settings] = await db.select().from(prSettings);
        return [!settings?.netPayableLedgerId && 'netPayableLedger'].filter(
          (x): x is string => !!x,
        );
      },
    });
  }
}
