-- One-time backfill (ADR 0097): where the main branch is the tenant's only branch, vouchers posted without a
-- branch are stamped with it. This is the single exception to voucher immutability; the guard is lifted for this
-- statement only, inside the migration's transaction. Tenants with branches of their own are left alone.
ALTER TABLE ac_vouchers DISABLE TRIGGER ac_vouchers_immutable;

UPDATE ac_vouchers SET branch_id = b.id
FROM branches b
WHERE ac_vouchers.branch_id IS NULL
  AND b.code = 'MAIN'
  AND (SELECT count(*) FROM branches) = 1;

ALTER TABLE ac_vouchers ENABLE TRIGGER ac_vouchers_immutable;
