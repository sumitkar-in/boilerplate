-- Every tenant has at least one branch. A tenant that set up none gets a main branch, which it may rename.
INSERT INTO branches (code, name)
SELECT 'MAIN', 'Main branch'
WHERE NOT EXISTS (SELECT 1 FROM branches);
