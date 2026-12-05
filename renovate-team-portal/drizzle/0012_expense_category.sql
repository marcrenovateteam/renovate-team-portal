ALTER TABLE entries ADD COLUMN expense_category TEXT
  CHECK (expense_category IN ('company', 'personal', 'project'));
