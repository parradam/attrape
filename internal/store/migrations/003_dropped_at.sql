ALTER TABLE tasks ADD COLUMN dropped_at TEXT;

-- The last update is the closest thing recorded to when a task was dropped.
UPDATE tasks SET dropped_at = updated_at WHERE status = 'dropped';
