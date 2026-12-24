package domain

import (
	"cmp"
	"slices"
	"strings"
	"time"
)

// DueWarningDays is how many days before its Due date a task's warning starts.
const DueWarningDays = 3

// Dates is what a task's dates mean on a given day. The UI words these; it
// doesn't work them out. A Do or Due date only means something while a task is
// open, so for a done or dropped one only ClosedOn is set.
type Dates struct {
	// DoArrived is true from the Do date onwards.
	DoArrived bool `json:"do_arrived"`
	// DueInDays is negative once the task is overdue.
	DueInDays *int `json:"due_in_days"`
	// DueWarning is true from DueWarningDays before the Due date onwards,
	// including when overdue.
	DueWarning bool `json:"due_warning"`
	// InToday is true if the task is in the Today view.
	InToday bool `json:"in_today"`
	// UpcomingOn is the day the task is under in Upcoming, or nil if it isn't
	// there.
	UpcomingOn *Date `json:"upcoming_on"`
	// ClosedOn is the day a done task was completed or a dropped one dropped.
	ClosedOn *Date `json:"closed_on"`
}

// DatesOn returns what the task's dates mean when it's today. loc decides which
// day a task was completed or dropped on.
func (t Task) DatesOn(today Date, loc *time.Location) Dates {
	var d Dates
	switch t.Status {
	case StatusDone:
		d.ClosedOn = dateOfPtr(t.CompletedAt, loc)
		return d
	case StatusDropped:
		d.ClosedOn = dateOfPtr(t.DroppedAt, loc)
		return d
	}
	d.DoArrived = t.DoAt != nil && *t.DoAt <= today
	if t.DueAt != nil {
		days := today.DaysUntil(*t.DueAt)
		d.DueInDays = &days
		d.DueWarning = days <= DueWarningDays
	}
	// Someday tasks are never in Today or Upcoming, whatever their dates.
	if t.List != ListSomeday {
		d.InToday = d.DoArrived || d.DueWarning
		d.UpcomingOn = earliestAfter(today, t.DoAt, t.DueAt)
	}
	return d
}

// earliestAfter returns the earliest of dates that's after today, or nil.
func earliestAfter(today Date, dates ...*Date) *Date {
	var first *Date
	for _, d := range dates {
		if d != nil && *d > today && (first == nil || *d < *first) {
			first = d
		}
	}
	return first
}

func dateOfPtr(t *time.Time, loc *time.Location) *Date {
	if t == nil {
		return nil
	}
	d := DateOf(*t, loc)
	return &d
}

// Today returns the tasks in the Today view: those with a Due warning first,
// soonest Due date first, then the rest, earliest Do date first.
func Today(tasks []Task, today Date) []Task {
	return datedView(tasks, today, func(d Dates) bool { return d.InToday }, func(t Task, d Dates) string {
		if d.DueWarning {
			return "1 " + string(*t.DueAt)
		}
		return "2 " + string(*t.DoAt)
	})
}

// Upcoming returns the tasks in the Upcoming view, each once, by the earlier of
// its future dates, soonest first.
func Upcoming(tasks []Task, today Date) []Task {
	return datedView(tasks, today, func(d Dates) bool { return d.UpcomingOn != nil }, func(_ Task, d Dates) string {
		return string(*d.UpcomingOn)
	})
}

// datedView returns the tasks that belong, sorted by key and then by when they
// were created. It never returns nil, so an empty view encodes as [].
func datedView(tasks []Task, today Date, belongs func(Dates) bool, key func(Task, Dates) string) []Task {
	// The timezone only affects ClosedOn, which neither view uses.
	dates := func(t Task) Dates { return t.DatesOn(today, time.UTC) }
	view := []Task{}
	for _, t := range tasks {
		if belongs(dates(t)) {
			view = append(view, t)
		}
	}
	slices.SortFunc(view, func(a, b Task) int {
		return cmp.Or(
			strings.Compare(key(a, dates(a)), key(b, dates(b))),
			a.CreatedAt.Compare(b.CreatedAt),
			cmp.Compare(a.ID, b.ID),
		)
	})
	return view
}
