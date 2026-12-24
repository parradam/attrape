// Package domain holds the application's business rules.
package domain

import (
	"errors"
	"strings"
	"time"
)

// Status is where a task is in its life.
type Status string

const (
	StatusOpen    Status = "open"
	StatusDone    Status = "done"
	StatusDropped Status = "dropped"
)

// List is where an open task belongs. Done and dropped tasks keep theirs, so
// reopening or restoring returns them to it.
type List string

const (
	ListInbox   List = "inbox"
	ListNext    List = "next"
	ListWaiting List = "waiting"
	ListSomeday List = "someday"
)

var (
	// ErrTitleRequired is returned when a task's title is blank.
	ErrTitleRequired = errors.New("title is required")
	// ErrInvalidList is returned for a list name that isn't one of the four.
	ErrInvalidList = errors.New("list must be inbox, next, waiting or someday")
	// ErrChanged is returned by Revert when the task has changed since the
	// state it was asked to revert from.
	ErrChanged = errors.New("the task has changed")
	// ErrInvalidState is returned by Revert for a state no task can be in.
	ErrInvalidState = errors.New("invalid task state")
)

// ParseList returns the list with the given name, or ErrInvalidList.
func ParseList(s string) (List, error) {
	switch l := List(s); l {
	case ListInbox, ListNext, ListWaiting, ListSomeday:
		return l, nil
	}
	return "", ErrInvalidList
}

// Task is a single thing to do.
type Task struct {
	ID          int64      `json:"id"`
	Title       string     `json:"title"`
	Description string     `json:"description"`
	Status      Status     `json:"status"`
	List        List       `json:"list"`
	ProjectID   *int64     `json:"project_id"`
	AreaID      *int64     `json:"area_id"`
	DoAt        *Date      `json:"do_at"`
	DueAt       *Date      `json:"due_at"`
	CompletedAt *time.Time `json:"completed_at"`
	DroppedAt   *time.Time `json:"dropped_at"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
}

// NewTask returns an open task with a trimmed title. It isn't saved yet.
func NewTask(title, description string, now time.Time) (Task, error) {
	title, err := cleanTitle(title)
	if err != nil {
		return Task{}, err
	}
	now = stamp(now)
	return Task{
		Title:       title,
		Description: description,
		Status:      StatusOpen,
		List:        ListInbox,
		CreatedAt:   now,
		UpdatedAt:   now,
	}, nil
}

// Edit changes the title, description and dates; a nil date clears it. Any
// date is allowed, including a Do date after the Due date. On error the task is
// unchanged.
func (t *Task) Edit(title, description string, doAt, dueAt *Date, now time.Time) error {
	title, err := cleanTitle(title)
	if err != nil {
		return err
	}
	t.Title = title
	t.Description = description
	t.DoAt = doAt
	t.DueAt = dueAt
	t.UpdatedAt = stamp(now)
	return nil
}

// Done and dropped tasks are frozen: Complete, Drop and Move change nothing
// until Reopen makes them open again. They can still be edited.

// Complete marks an open task done.
func (t *Task) Complete(now time.Time) {
	if t.Status != StatusOpen {
		return
	}
	now = stamp(now)
	t.Status = StatusDone
	t.CompletedAt = &now
	t.UpdatedAt = now
}

// Drop marks an open task dropped.
func (t *Task) Drop(now time.Time) {
	if t.Status != StatusOpen {
		return
	}
	now = stamp(now)
	t.Status = StatusDropped
	t.DroppedAt = &now
	t.UpdatedAt = now
}

// Reopen marks a done or dropped task open again, back in its list. For a
// dropped task this is restoring it. Reopening an open task changes nothing.
func (t *Task) Reopen(now time.Time) {
	if t.Status == StatusOpen {
		return
	}
	t.Status = StatusOpen
	t.CompletedAt = nil
	t.DroppedAt = nil
	t.UpdatedAt = stamp(now)
}

// Move puts an open task in another list. Moving it to the list it's
// already in changes nothing. An unknown list returns ErrInvalidList, whatever
// the task's status, and leaves the task unchanged.
func (t *Task) Move(list List, now time.Time) error {
	if _, err := ParseList(string(list)); err != nil {
		return err
	}
	if t.Status != StatusOpen || t.List == list {
		return nil
	}
	t.List = list
	t.UpdatedAt = stamp(now)
	return nil
}

// stamp returns now in UTC to the microsecond, the precision timestamps are
// stored at, so a task looks the same before and after it's saved.
func stamp(now time.Time) time.Time {
	return now.UTC().Truncate(time.Microsecond)
}

func stampPtr(t *time.Time) *time.Time {
	if t == nil {
		return nil
	}
	s := stamp(*t)
	return &s
}

func cleanTitle(title string) (string, error) {
	title = strings.TrimSpace(title)
	if title == "" {
		return "", ErrTitleRequired
	}
	return title, nil
}

// State is the part of a task that moves and status changes affect. Undo and
// redo put a task back to an earlier State with Revert.
type State struct {
	Status      Status     `json:"status"`
	List        List       `json:"list"`
	CompletedAt *time.Time `json:"completed_at"`
	DroppedAt   *time.Time `json:"dropped_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
}

// State returns the task's current State.
func (t *Task) State() State {
	return State{Status: t.Status, List: t.List, CompletedAt: t.CompletedAt, DroppedAt: t.DroppedAt, UpdatedAt: t.UpdatedAt}
}

// Equal reports whether two states are the same, comparing times as instants.
func (s State) Equal(o State) bool {
	return s.Status == o.Status && s.List == o.List &&
		sameTime(s.CompletedAt, o.CompletedAt) && sameTime(s.DroppedAt, o.DroppedAt) &&
		s.UpdatedAt.Equal(o.UpdatedAt)
}

// Revert puts the task back from one State to another, exactly, for undo and
// redo. It returns ErrChanged if the task's status, list, completed time or
// dropped time no longer match from, and ErrInvalidState if to isn't a state a
// task can be in or isn't one a single change could reach from from: an open
// task moving list, or a status change within one list. Either way the task is
// unchanged. A task edited since from keeps the time of its edit; otherwise it
// gets to's updated time. Dates are never touched.
func (t *Task) Revert(from, to State) error {
	if err := to.valid(); err != nil {
		return err
	}
	if from.List != to.List && (from.Status != StatusOpen || to.Status != StatusOpen) {
		return ErrInvalidState
	}
	if t.Status != from.Status || t.List != from.List ||
		!sameTime(t.CompletedAt, from.CompletedAt) || !sameTime(t.DroppedAt, from.DroppedAt) {
		return ErrChanged
	}
	if t.UpdatedAt.Equal(from.UpdatedAt) {
		t.UpdatedAt = stamp(to.UpdatedAt)
	}
	t.Status = to.Status
	t.List = to.List
	t.CompletedAt = stampPtr(to.CompletedAt)
	t.DroppedAt = stampPtr(to.DroppedAt)
	return nil
}

// valid reports whether a task can be in s: a known status and list, an
// updated time, a completed time if and only if it's done, and a dropped time
// if and only if it's dropped.
func (s State) valid() error {
	if _, err := ParseList(string(s.List)); err != nil || s.UpdatedAt.IsZero() {
		return ErrInvalidState
	}
	switch s.Status {
	case StatusOpen, StatusDone, StatusDropped:
	default:
		return ErrInvalidState
	}
	if !setOnlyIf(s.CompletedAt, s.Status == StatusDone) || !setOnlyIf(s.DroppedAt, s.Status == StatusDropped) {
		return ErrInvalidState
	}
	return nil
}

// setOnlyIf reports whether t is a real time when want is true, and nil when
// it's false.
func setOnlyIf(t *time.Time, want bool) bool {
	if !want {
		return t == nil
	}
	return t != nil && !t.IsZero()
}

func sameTime(a, b *time.Time) bool {
	if a == nil || b == nil {
		return a == b
	}
	return a.Equal(*b)
}
