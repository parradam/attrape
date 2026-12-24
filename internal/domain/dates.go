package domain

// DueWarningDays is how many days before its Due date a task's warning starts.
const DueWarningDays = 3

// Dates is what a task's dates mean on a given day. The UI words these; it
// doesn't work them out. Only an open task's dates mean anything, so for a done
// or dropped one they're all unset.
type Dates struct {
	// DoArrived is true from the Do date onwards.
	DoArrived bool `json:"do_arrived"`
	// DueInDays is negative once the task is overdue.
	DueInDays *int `json:"due_in_days"`
	// DueWarning is true from DueWarningDays before the Due date onwards,
	// including when overdue.
	DueWarning bool `json:"due_warning"`
}

// DatesOn returns what the task's dates mean when it's today.
func (t Task) DatesOn(today Date) Dates {
	var d Dates
	if t.Status != StatusOpen {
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
