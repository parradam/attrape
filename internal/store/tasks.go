package store

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/parradam/attrape/internal/domain"
)

// ErrNotFound is returned when a row doesn't exist.
var ErrNotFound = errors.New("not found")

// timeLayout stores UTC timestamps at a fixed width so they sort as text.
const timeLayout = "2006-01-02T15:04:05.000000Z"

const taskColumns = `id, title, description, status, list, project_id, area_id,
	do_at, due_at, completed_at, dropped_at, created_at, updated_at`

// taskOrder is the order of open tasks in a list: those whose Do date has
// arrived, then those with no Do date, then those with a future one. Within
// each, the soonest Do date is first, then the oldest task. Its parameter is
// today. Completed and Dropped show the newest first instead.
const taskOrder = `CASE WHEN do_at <= ? THEN 0 WHEN do_at IS NULL THEN 1 ELSE 2 END, do_at, created_at, id`

// CreateTask inserts t and sets its ID.
func (s *Store) CreateTask(ctx context.Context, t *domain.Task) error {
	res, err := s.db.ExecContext(ctx, `INSERT INTO tasks (title, description, status, list, project_id, area_id,
		do_at, due_at, completed_at, dropped_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		t.Title, t.Description, t.Status, t.List, t.ProjectID, t.AreaID,
		t.DoAt, t.DueAt, formatTimePtr(t.CompletedAt), formatTimePtr(t.DroppedAt),
		formatTime(t.CreatedAt), formatTime(t.UpdatedAt))
	if err != nil {
		return err
	}
	t.ID, err = res.LastInsertId()
	return err
}

// GetTask returns the task with the given ID, or ErrNotFound.
func (s *Store) GetTask(ctx context.Context, id int64) (domain.Task, error) {
	row := s.db.QueryRowContext(ctx, `SELECT `+taskColumns+` FROM tasks WHERE id = ?`, id)
	t, err := scanTask(row)
	if errors.Is(err, sql.ErrNoRows) {
		return domain.Task{}, ErrNotFound
	}
	return t, err
}

// UpdateTask saves every field of t, or returns ErrNotFound.
func (s *Store) UpdateTask(ctx context.Context, t domain.Task) error {
	res, err := s.db.ExecContext(ctx, `UPDATE tasks SET title = ?, description = ?, status = ?, list = ?,
		project_id = ?, area_id = ?, do_at = ?, due_at = ?, completed_at = ?, dropped_at = ?, created_at = ?, updated_at = ?
		WHERE id = ?`,
		t.Title, t.Description, t.Status, t.List, t.ProjectID, t.AreaID,
		t.DoAt, t.DueAt, formatTimePtr(t.CompletedAt), formatTimePtr(t.DroppedAt),
		formatTime(t.CreatedAt), formatTime(t.UpdatedAt), t.ID)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrNotFound
	}
	return nil
}

// ListOpen returns the open tasks in list: the Inbox, Next Actions, Waiting
// or Someday view, as it is on the day today.
func (s *Store) ListOpen(ctx context.Context, list domain.List, today domain.Date) ([]domain.Task, error) {
	return s.listTasks(ctx, `status = 'open' AND list = ?`, taskOrder, list, today)
}

// ListDated returns the open tasks that have a Do or Due date, in no useful
// order. domain.Today and domain.Upcoming pick and sort the ones they show.
func (s *Store) ListDated(ctx context.Context) ([]domain.Task, error) {
	return s.listTasks(ctx, `status = 'open' AND (do_at IS NOT NULL OR due_at IS NOT NULL)`, `id`)
}

// ListCompleted returns done tasks, most recently completed first.
func (s *Store) ListCompleted(ctx context.Context) ([]domain.Task, error) {
	return s.listTasks(ctx, `status = 'done'`, `completed_at DESC, id DESC`)
}

// ListDropped returns dropped tasks, most recently dropped first.
func (s *Store) ListDropped(ctx context.Context) ([]domain.Task, error) {
	return s.listTasks(ctx, `status = 'dropped'`, `dropped_at DESC, id DESC`)
}

// listTasks returns the tasks matching where, in order. It never returns a
// nil slice, so an empty view encodes as [].
func (s *Store) listTasks(ctx context.Context, where, order string, args ...any) ([]domain.Task, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT `+taskColumns+` FROM tasks WHERE `+where+` ORDER BY `+order, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	tasks := []domain.Task{}
	for rows.Next() {
		t, err := scanTask(rows)
		if err != nil {
			return nil, err
		}
		tasks = append(tasks, t)
	}
	return tasks, rows.Err()
}

type scanner interface {
	Scan(dest ...any) error
}

func scanTask(row scanner) (domain.Task, error) {
	var (
		t                      domain.Task
		completedAt, droppedAt sql.NullString
		createdAt, updatedAt   string
	)
	err := row.Scan(&t.ID, &t.Title, &t.Description, &t.Status, &t.List, &t.ProjectID, &t.AreaID,
		&t.DoAt, &t.DueAt, &completedAt, &droppedAt, &createdAt, &updatedAt)
	if err != nil {
		return domain.Task{}, err
	}

	var errs []error
	t.CompletedAt, err = parseTimePtr(completedAt)
	errs = append(errs, err)
	t.DroppedAt, err = parseTimePtr(droppedAt)
	errs = append(errs, err)
	t.CreatedAt, err = parseTime(createdAt)
	errs = append(errs, err)
	t.UpdatedAt, err = parseTime(updatedAt)
	errs = append(errs, err)
	return t, errors.Join(errs...)
}

func formatTime(t time.Time) string {
	return t.UTC().Format(timeLayout)
}

func formatTimePtr(t *time.Time) any {
	if t == nil {
		return nil
	}
	return formatTime(*t)
}

func parseTime(s string) (time.Time, error) {
	return time.Parse(time.RFC3339Nano, s)
}

func parseTimePtr(s sql.NullString) (*time.Time, error) {
	if !s.Valid {
		return nil, nil
	}
	t, err := parseTime(s.String)
	if err != nil {
		return nil, err
	}
	return &t, nil
}
