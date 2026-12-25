-- The calendar entry of a scheduled induction step.
ALTER TABLE onb_tasks ADD COLUMN IF NOT EXISTS calendar_event_id uuid;
