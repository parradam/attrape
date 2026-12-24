package domain

import (
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"
)

// today is Monday 1 March 2027, as in the 001d spec.
const today = Date("2027-03-01")

func datePtr(d Date) *Date { return &d }

func sameDate(a, b *Date) bool {
	if a == nil || b == nil {
		return a == b
	}
	return *a == *b
}

func mustTimezone(t *testing.T, name string) *time.Location {
	t.Helper()
	loc, err := ParseTimezone(name)
	if err != nil {
		t.Fatal(err)
	}
	return loc
}

func TestParseDate(t *testing.T) {
	tests := []struct {
		in string
		ok bool
	}{
		{"2027-03-05", true},
		{"2028-02-29", true},
		{"1999-12-31", true},
		{"2027-03-05T09:00:00Z", false},
		{"2027-02-30", false},
		{"2027-3-5", false},
		{"tomorrow", false},
		{"", false},
	}
	for _, tt := range tests {
		t.Run(tt.in, func(t *testing.T) {
			got, err := ParseDate(tt.in)
			var decoded Date
			body, _ := json.Marshal(tt.in)
			jsonErr := json.Unmarshal(body, &decoded)
			if tt.ok {
				if err != nil || got != Date(tt.in) {
					t.Errorf("got %q, %v, want %q", got, err, tt.in)
				}
				if jsonErr != nil || decoded != Date(tt.in) {
					t.Errorf("from JSON got %q, %v, want %q", decoded, jsonErr, tt.in)
				}
				return
			}
			if !errors.Is(err, ErrInvalidDate) {
				t.Errorf("err = %v, want %v", err, ErrInvalidDate)
			}
			if !errors.Is(jsonErr, ErrInvalidDate) {
				t.Errorf("from JSON err = %v, want %v", jsonErr, ErrInvalidDate)
			}
		})
	}
}

func TestEditDates(t *testing.T) {
	past, future := datePtr("2027-02-01"), datePtr("2027-04-01")
	tests := []struct {
		name              string
		startDo, startDue *Date
		doAt, dueAt       *Date
	}{
		{"set both", nil, nil, past, future},
		{"set Do only", nil, nil, future, nil},
		{"set Due only", nil, nil, nil, future},
		{"Do after Due", nil, nil, future, past},
		{"change both", past, past, future, future},
		{"clear Do", past, future, nil, future},
		{"clear Due", past, future, past, nil},
		{"clear both", past, future, nil, nil},
	}
	for _, status := range []Status{StatusOpen, StatusDone, StatusDropped} {
		for _, tt := range tests {
			t.Run(string(status)+"/"+tt.name, func(t *testing.T) {
				task := Task{Title: "Book MOT", Status: status, List: ListNext, DoAt: tt.startDo, DueAt: tt.startDue}
				if err := task.Edit("Book MOT", "", tt.doAt, tt.dueAt, t1); err != nil {
					t.Fatal(err)
				}
				if !sameDate(task.DoAt, tt.doAt) || !sameDate(task.DueAt, tt.dueAt) {
					t.Errorf("dates = %v, %v, want %v, %v", task.DoAt, task.DueAt, tt.doAt, tt.dueAt)
				}
				if task.Status != status || task.List != ListNext {
					t.Errorf("status, list = %q, %q, want unchanged", task.Status, task.List)
				}
			})
		}
	}

	t.Run("a blank title changes no dates", func(t *testing.T) {
		task := Task{Title: "Book MOT", Status: StatusOpen, DoAt: past}
		if err := task.Edit(" ", "", future, future, t1); !errors.Is(err, ErrTitleRequired) {
			t.Fatalf("err = %v, want %v", err, ErrTitleRequired)
		}
		if !sameDate(task.DoAt, past) || task.DueAt != nil {
			t.Errorf("dates = %v, %v, want unchanged", task.DoAt, task.DueAt)
		}
	})
}

func TestDoArrived(t *testing.T) {
	for d, want := range map[Date]bool{"2027-02-28": true, today: true, "2027-03-02": false} {
		task := Task{Status: StatusOpen, DoAt: &d}
		if got := task.DatesOn(today, time.UTC).DoArrived; got != want {
			t.Errorf("Do %s: arrived = %v, want %v", d, got, want)
		}
	}
	if (Task{Status: StatusOpen}).DatesOn(today, time.UTC).DoArrived {
		t.Error("a task with no Do date has arrived")
	}
}

func TestDueWarning(t *testing.T) {
	tests := []struct {
		due     Date
		days    int
		warning bool
	}{
		{"2027-03-05", 4, false},
		{"2027-03-04", 3, true},
		{"2027-03-03", 2, true},
		{"2027-03-02", 1, true},
		{"2027-03-01", 0, true},
		{"2027-02-28", -1, true},
		{"2027-02-27", -2, true},
	}
	for _, tt := range tests {
		t.Run(string(tt.due), func(t *testing.T) {
			got := Task{Status: StatusOpen, DueAt: &tt.due}.DatesOn(today, time.UTC)
			if got.DueInDays == nil || *got.DueInDays != tt.days {
				t.Errorf("due in days = %v, want %d", got.DueInDays, tt.days)
			}
			if got.DueWarning != tt.warning {
				t.Errorf("warning = %v, want %v", got.DueWarning, tt.warning)
			}
		})
	}
	if got := (Task{Status: StatusOpen}).DatesOn(today, time.UTC); got.DueInDays != nil || got.DueWarning {
		t.Errorf("no Due date: got %+v", got)
	}
}

func TestTodayFollowsTimezone(t *testing.T) {
	now := time.Date(2027, 6, 30, 23, 30, 0, 0, time.UTC)
	if got := DateOf(now, mustTimezone(t, "Europe/London")); got != "2027-07-01" {
		t.Errorf("London = %s, want 2027-07-01", got)
	}
	if got := DateOf(now, time.UTC); got != "2027-06-30" {
		t.Errorf("UTC = %s, want 2027-06-30", got)
	}
}

// UK clocks go forward on 28 March 2027 and back on 31 October 2027.
func TestDaysAcrossClockChanges(t *testing.T) {
	loc := mustTimezone(t, "Europe/London")
	tests := []struct {
		now  time.Time
		due  Date
		want int
	}{
		{time.Date(2027, 3, 27, 23, 59, 0, 0, loc), "2027-03-29", 2},
		{time.Date(2027, 3, 28, 0, 0, 0, 0, loc), "2027-03-29", 1},
		{time.Date(2027, 10, 30, 23, 59, 0, 0, loc), "2027-11-01", 2},
		{time.Date(2027, 10, 31, 0, 0, 0, 0, loc), "2027-11-01", 1},
	}
	for _, tt := range tests {
		if got := DateOf(tt.now, loc).DaysUntil(tt.due); got != tt.want {
			t.Errorf("%v to %s = %d days, want %d", tt.now, tt.due, got, tt.want)
		}
	}
}

func TestParseTimezone(t *testing.T) {
	for name, want := range map[string]string{"": "UTC", "UTC": "UTC", "Europe/London": "Europe/London"} {
		loc, err := ParseTimezone(name)
		if err != nil || loc.String() != want {
			t.Errorf("%q = %v, %v, want %s", name, loc, err, want)
		}
	}
	for _, name := range []string{"Europe/Londn", "Local"} {
		if _, err := ParseTimezone(name); err == nil || !strings.Contains(err.Error(), name) {
			t.Errorf("%q: err = %v, want one naming the value", name, err)
		}
	}
}

func TestClosedOn(t *testing.T) {
	// 00:30 on 1 July in London is 23:30 on 30 June in UTC.
	at := time.Date(2027, 6, 30, 23, 30, 0, 0, time.UTC)
	for _, act := range []func(*Task){func(t *Task) { t.Complete(at) }, func(t *Task) { t.Drop(at) }} {
		task := Task{Status: StatusOpen, List: ListNext}
		act(&task)
		for name, want := range map[string]Date{"Europe/London": "2027-07-01", "UTC": "2027-06-30"} {
			got := task.DatesOn(today, mustTimezone(t, name)).ClosedOn
			if got == nil || *got != want {
				t.Errorf("%s in %s: closed on %v, want %s", task.Status, name, got, want)
			}
		}
	}
	if got := (Task{Status: StatusOpen}).DatesOn(today, time.UTC).ClosedOn; got != nil {
		t.Errorf("open task closed on %v, want none", *got)
	}
}
