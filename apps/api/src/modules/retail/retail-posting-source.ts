import { Injectable, OnModuleInit } from '@nestjs/common';
import { retailSettings } from './entities/retail';
import { PostingSources } from '../accounting';

/** Tells accounting's integration page what this module still needs before it can post. */
@Injectable()
export class RetailPostingSource implements OnModuleInit {
  constructor(private readonly sources: PostingSources) {}

  onModuleInit() {
    this.sources.register({
      moduleKey: 'retail',
      missing: async (db) => {
        const [settings] = await db.select().from(retailSettings);
        return [!settings?.salesLedgerId && 'salesLedger'].filter(
          (x): x is string => !!x,
        );
      },
    });
  }
}
