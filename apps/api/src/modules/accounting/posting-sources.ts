import { Injectable } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

/** A module that posts to the books, and what it still needs before it can. */
export interface PostingSource {
  moduleKey: string;
  /** Codes of what is not set up, read without changing anything. */
  missing: (db: NodePgDatabase) => Promise<string[]>;
}

/** Modules register themselves in `onModuleInit`, so accounting never imports them. */
@Injectable()
export class PostingSources {
  private readonly sources = new Map<string, PostingSource>();

  register(source: PostingSource) {
    this.sources.set(source.moduleKey, source);
  }

  all(): PostingSource[] {
    return [...this.sources.values()];
  }
}
