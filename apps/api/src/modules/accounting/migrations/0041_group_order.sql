-- Where a group sits among its siblings on the chart and statements, and the statutory schedule line it maps to.
ALTER TABLE ac_groups ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;
ALTER TABLE ac_groups ADD COLUMN IF NOT EXISTS schedule varchar(120);
