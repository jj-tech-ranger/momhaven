-- Single-current-record partial unique indexes ensuring at most one active
-- (is_current = true) row per entity across versioned clinical tables.

CREATE UNIQUE INDEX IF NOT EXISTS uniq_current_child_profile_entry
  ON child_profile_entries (child_id)
  WHERE is_current = true;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_current_child_lifecycle_history
  ON child_lifecycle_history (child_id)
  WHERE is_current = true;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_current_maternal_obstetric_entry
  ON maternal_obstetric_entries (mother_id)
  WHERE is_current = true;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_current_pregnancy_dating_entry
  ON pregnancy_dating_entries (pregnancy_id)
  WHERE is_current = true;
