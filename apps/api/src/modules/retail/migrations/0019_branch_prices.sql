-- A price may belong to a customer, a group or a branch; a branch may also narrow the first two.
ALTER TABLE retail_prices ADD COLUMN branch_id uuid;
ALTER TABLE retail_prices DROP CONSTRAINT retail_prices_check;
ALTER TABLE retail_prices ADD CONSTRAINT retail_prices_who CHECK (
  num_nonnulls(party_id, group_id) <= 1 AND num_nonnulls(party_id, group_id, branch_id) >= 1
);
DROP INDEX retail_prices_one;
CREATE UNIQUE INDEX retail_prices_one ON retail_prices (
  item_id,
  coalesce(party_id, group_id, '00000000-0000-0000-0000-000000000000'::uuid),
  coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid),
  valid_from
);
