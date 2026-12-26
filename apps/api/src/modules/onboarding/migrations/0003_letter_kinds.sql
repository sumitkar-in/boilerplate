-- Longer letter kinds, such as employment_verification.
ALTER TABLE onb_letter_templates ALTER COLUMN kind TYPE varchar(32);
ALTER TABLE onb_letters ALTER COLUMN kind TYPE varchar(32);
