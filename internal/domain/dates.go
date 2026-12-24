package domain

import "time"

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
	return d
}

func dateOfPtr(t *time.Time, loc *time.Location) *Date {
	if t == nil {
		return nil
	}
	d := DateOf(*t, loc)
	return &d
}
