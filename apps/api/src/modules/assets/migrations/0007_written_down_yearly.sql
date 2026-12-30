-- Written down value is now charged on the value at the start of the financial year. An asset already running
-- goes on from its present value, so nothing booked before is charged again or taken back.
UPDATE assets_assets SET
  rebased_minor = depreciated_minor,
  rebased_from = CASE WHEN depreciated_through IS NULL THEN rebased_from ELSE depreciated_through + 1 END
WHERE method = 'wdv' AND status <> 'disposed';
