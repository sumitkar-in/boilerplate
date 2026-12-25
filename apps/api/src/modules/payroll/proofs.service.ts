import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  DocumentsService,
  UserLinksService,
  type UploadedDocument,
} from '../people';
import {
  prDeclaration,
  prDeclarationItem,
  prDeclarationProof,
  prRentPeriod,
} from './entities/declaration';

export const PREVIOUS_EMPLOYER = 'previous';
const MAX_PROOFS = 40;

/** The files an employee puts behind their claims. They are kept as employee documents. */
@Injectable()
export class ProofsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly documents: DocumentsService,
    private readonly links: UserLinksService,
  ) {}

  list(tenant: TenantContext, declarationId: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          id: prDeclarationProof.id,
          claim: prDeclarationProof.claim,
          fileName: prDeclarationProof.fileName,
        })
        .from(prDeclarationProof)
        .where(eq(prDeclarationProof.declarationId, declarationId))
        .orderBy(asc(prDeclarationProof.createdAt)),
    );
  }

  async add(
    tenant: TenantContext,
    year: number,
    claim: string,
    file: UploadedDocument | undefined,
  ) {
    const me = await this.links.self(tenant);
    const declaration = await this.own(tenant, me.id, year);
    await this.assertClaimed(tenant, declaration.id, claim);
    if ((await this.list(tenant, declaration.id)).length >= MAX_PROOFS)
      throw new ConflictException('No more proofs can be added');
    const document = await this.documents.upload(
      tenant,
      me.id,
      { category: 'tax_proof', title: `Tax proof ${year}: ${claim}` },
      file,
    );
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.insert(prDeclarationProof).values({
        declarationId: declaration.id,
        claim,
        documentId: document.id,
        fileName: document.fileName,
      }),
    );
    return this.list(tenant, declaration.id);
  }

  /** Drops the files of claims that are no longer made. */
  async prune(
    tenant: TenantContext,
    declarationId: string,
    employeeId: string,
  ) {
    const gone = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const claimed = new Set([
        PREVIOUS_EMPLOYER,
        ...(await this.claimsOf(db, declarationId)),
      ]);
      const [row] = await db
        .select()
        .from(prDeclaration)
        .where(eq(prDeclaration.id, declarationId));
      if (!row?.previousIncomeMinor && !row?.previousTdsMinor)
        claimed.delete(PREVIOUS_EMPLOYER);
      const proofs = await db
        .select()
        .from(prDeclarationProof)
        .where(eq(prDeclarationProof.declarationId, declarationId));
      return proofs.filter((p) => !claimed.has(p.claim));
    });
    for (const proof of gone) {
      await this.documents.remove(tenant, employeeId, proof.documentId);
      await this.tenantDb.withTenantDb(tenant, (db) =>
        db
          .delete(prDeclarationProof)
          .where(eq(prDeclarationProof.id, proof.id)),
      );
    }
  }

  async remove(tenant: TenantContext, id: string) {
    const me = await this.links.self(tenant);
    const found = await this.find(tenant, id);
    if (found.employeeId !== me.id) assertFound(undefined, 'Proof');
    if (found.status === 'verified')
      throw new ConflictException('A verified declaration keeps its proofs');
    await this.documents.remove(tenant, me.id, found.documentId);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.delete(prDeclarationProof).where(eq(prDeclarationProof.id, id)),
    );
    return { ok: true };
  }

  /** The bytes, for the person they belong to (`own`) or for a verifier. */
  async download(tenant: TenantContext, id: string, own = false) {
    const found = await this.find(tenant, id);
    if (own && found.employeeId !== (await this.links.self(tenant)).id)
      assertFound(undefined, 'Proof');
    return this.documents.download(tenant, found.employeeId, found.documentId);
  }

  private async find(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          documentId: prDeclarationProof.documentId,
          employeeId: prDeclaration.employeeId,
          status: prDeclaration.status,
        })
        .from(prDeclarationProof)
        .innerJoin(
          prDeclaration,
          eq(prDeclaration.id, prDeclarationProof.declarationId),
        )
        .where(eq(prDeclarationProof.id, id)),
    );
    return assertFound(row, 'Proof');
  }

  private async own(tenant: TenantContext, employeeId: string, year: number) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(prDeclaration)
        .where(
          and(
            eq(prDeclaration.employeeId, employeeId),
            eq(prDeclaration.taxYear, year),
          ),
        ),
    );
    const found = assertFound(row, 'Declaration');
    if (found.status === 'verified')
      throw new ConflictException(
        'It has been verified: ask for it to be reopened',
      );
    return found;
  }

  private async assertClaimed(
    tenant: TenantContext,
    declarationId: string,
    claim: string,
  ) {
    if (claim === PREVIOUS_EMPLOYER) return;
    const claimed = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.claimsOf(db, declarationId),
    );
    if (!claimed.includes(claim))
      throw new BadRequestException('There is no such claim to prove');
  }

  /** Deduction codes and rent period ids. */
  private async claimsOf(db: NodePgDatabase, declarationId: string) {
    const items = await db
      .select({ key: prDeclarationItem.code })
      .from(prDeclarationItem)
      .where(eq(prDeclarationItem.declarationId, declarationId));
    const rent = await db
      .select({ key: prRentPeriod.id })
      .from(prRentPeriod)
      .where(eq(prRentPeriod.declarationId, declarationId));
    return [...items, ...rent].map((r) => r.key);
  }
}
