-- Groups kept by the company's identity provider are not edited by hand.
ALTER TABLE user_groups ADD COLUMN IF NOT EXISTS directory_managed boolean NOT NULL DEFAULT false;
ALTER TABLE user_groups ADD COLUMN IF NOT EXISTS external_id varchar(255);
