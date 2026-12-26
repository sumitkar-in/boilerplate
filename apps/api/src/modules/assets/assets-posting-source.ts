import { Injectable, OnModuleInit } from '@nestjs/common';
import { assetsSettings } from './entities/asset';
import { assetsCategory } from './entities/category';
import { PostingSources } from '../accounting';

/** Tells accounting's integration page what this module still needs before it can post. */
@Injectable()
export class AssetsPostingSource implements OnModuleInit {
  constructor(private readonly sources: PostingSources) {}

  onModuleInit() {
    this.sources.register({
      moduleKey: 'assets',
      missing: async (db) => {
        const categories = await db.select().from(assetsCategory);
        const [settings] = await db.select().from(assetsSettings);
        return [
          categories.some(
            (c) =>
              !c.assetLedgerId || !c.accumulatedLedgerId || !c.expenseLedgerId,
          ) && 'categoryLedgers',
          !settings?.gainLossLedgerId && 'gainLossLedger',
        ].filter((x): x is string => !!x);
      },
    });
  }
}
