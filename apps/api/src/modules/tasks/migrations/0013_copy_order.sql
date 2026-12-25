-- now() is the start of the transaction, so rows copied together tied and lost their order.
ALTER TABLE task_checklist_items ALTER COLUMN created_at SET DEFAULT clock_timestamp();
ALTER TABLE task_custom_fields ALTER COLUMN created_at SET DEFAULT clock_timestamp();
ALTER TABLE task_groupings ALTER COLUMN created_at SET DEFAULT clock_timestamp();
