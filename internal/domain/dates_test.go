package domain

import (
	"slices"
	"testing"
	"time"
)

// TestTodayAndUpcoming covers the table under "Today and Upcoming" in
// specs/001d-spec.md, rows R1 to R12, using the days next to where the answer
// changes. Today is 1 March 2027.
func TestTodayAndUpcoming(t *testing.T) {
	const (
		none      = Date("")
		yesterday = Date("2027-02-28")
		tomorrow  = Date("2027-03-02")
		in3Days   = Date("2027-03-04")
		in4Days   = Date("2027-03-05")
		later     = Date("2027-04-01")
	)
	tests := []struct {
		row      string
		do, due  Date
		inToday  bool
		warning  bool
		upcoming Date
	}{
		{"R1", none, none, false, false, none},
		{"R2", yesterday, none, true, false, none},
		{"R2", today, none, true, false, none},
		{"R3", tomorrow, none, false, false, tomorrow},
		{"R3", later, none, false, false, later},
		{"R4", none, in4Days, false, false, in4Days},
		{"R5", none, tomorrow, true, true, tomorrow},
		{"R5", none, in3Days, true, true, in3Days},
		{"R6", none, today, true, true, none},
		{"R6", none, yesterday, true, true, none},
		{"R7", yesterday, in4Days, true, false, in4Days},
		{"R7", today, in4Days, true, false, in4Days},
		{"R8", tomorrow, in4Days, false, false, tomorrow},
		{"R8", later, in4Days, false, false, in4Days},
		{"R9", tomorrow, in3Days, true, true, tomorrow},
		{"R9", in3Days, tomorrow, true, true, tomorrow},
		{"R10", tomorrow, today, true, true, tomorrow},
		{"R10", tomorrow, yesterday, true, true, tomorrow},
		{"R11", yesterday, tomorrow, true, true, tomorrow},
		{"R11", today, in3Days, true, true, in3Days},
		{"R12", today, today, true, true, none},
		{"R12", yesterday, yesterday, true, true, none},
	}
	optional := func(d Date) *Date {
		if d == none {
			return nil
		}
		return &d
	}
	for _, list := range []List{ListInbox, ListNext, ListWaiting} {
		for _, tt := range tests {
			t.Run(string(list)+"/"+tt.row+" do "+string(tt.do)+" due "+string(tt.due), func(t *testing.T) {
				task := Task{Title: "a", Status: StatusOpen, List: list, DoAt: optional(tt.do), DueAt: optional(tt.due)}

				got := task.DatesOn(today, time.UTC)
				if got.InToday != tt.inToday || got.DueWarning != tt.warning {
					t.Errorf("in Today = %v, warning = %v, want %v, %v", got.InToday, got.DueWarning, tt.inToday, tt.warning)
				}
				if !sameDate(got.UpcomingOn, optional(tt.upcoming)) {
					t.Errorf("upcoming on %v, want %q", got.UpcomingOn, tt.upcoming)
				}
				if n := len(Today([]Task{task}, today)); (n == 1) != tt.inToday {
					t.Errorf("Today has %d tasks, want in Today = %v", n, tt.inToday)
				}
				if n := len(Upcoming([]Task{task}, today)); (n == 1) != (tt.upcoming != none) {
					t.Errorf("Upcoming has %d tasks, want in Upcoming = %v", n, tt.upcoming != none)
				}
			})
		}
	}
}

func TestNotInTodayOrUpcoming(t *testing.T) {
	due := Date("2027-03-02")
	for name, task := range map[string]Task{
		"someday": {Status: StatusOpen, List: ListSomeday},
		"done":    {Status: StatusDone, List: ListNext, CompletedAt: &t0},
		"dropped": {Status: StatusDropped, List: ListNext, DroppedAt: &t0},
	} {
		t.Run(name, func(t *testing.T) {
			task.DoAt, task.DueAt = datePtr(today), &due
			if d := task.DatesOn(today, time.UTC); d.InToday || d.UpcomingOn != nil {
				t.Errorf("got %+v, want in neither", d)
			}
			if got := Today([]Task{task}, today); len(got) != 0 {
				t.Errorf("Today = %v, want empty", got)
			}
			if got := Upcoming([]Task{task}, today); len(got) != 0 {
				t.Errorf("Upcoming = %v, want empty", got)
			}
		})
	}
}

// dated builds an open task created id minutes after t0.
func dated(id int64, title string, do, due Date) Task {
	task := Task{ID: id, Title: title, Status: StatusOpen, List: ListNext,
		CreatedAt: t0.Add(time.Duration(id) * time.Minute)}
	if do != "" {
		task.DoAt = &do
	}
	if due != "" {
		task.DueAt = &due
	}
	return task
}

func assertOrder(t *testing.T, tasks []Task, want ...string) {
	t.Helper()
	got := []string{}
	for _, task := range tasks {
		got = append(got, task.Title)
	}
	if !slices.Equal(got, want) {
		t.Errorf("order = %q\nwant    %q", got, want)
	}
}

func TestTodayOrder(t *testing.T) {
	tasks := []Task{
		dated(9, "do today, newer", "2027-03-01", ""),
		dated(2, "do today, older", "2027-03-01", ""),
		dated(3, "do last week, due far off", "2027-02-22", "2027-04-01"),
		dated(4, "due tomorrow, newer", "", "2027-03-02"),
		dated(1, "due tomorrow, older", "2027-02-01", "2027-03-02"),
		dated(5, "overdue", "", "2027-02-20"),
		dated(6, "due in 3 days", "2027-03-03", "2027-03-04"),
		dated(7, "not today", "2027-03-02", ""),
	}
	assertOrder(t, Today(tasks, today),
		"overdue", "due tomorrow, older", "due tomorrow, newer", "due in 3 days",
		"do last week, due far off", "do today, older", "do today, newer")
}

func TestUpcomingOrder(t *testing.T) {
	tasks := []Task{
		dated(1, "a year ahead", "2028-03-01", ""),
		dated(8, "do Friday, newer", "2027-03-05", ""),
		dated(2, "due Friday, older", "2027-04-01", "2027-03-05"),
		dated(3, "do tomorrow, due Friday", "2027-03-02", "2027-03-05"),
		dated(4, "do today, due Wednesday", "2027-03-01", "2027-03-03"),
		dated(5, "today only", "2027-03-01", ""),
	}
	assertOrder(t, Upcoming(tasks, today),
		"do tomorrow, due Friday", "do today, due Wednesday",
		"due Friday, older", "do Friday, newer", "a year ahead")
}
