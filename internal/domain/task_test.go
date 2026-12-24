package domain

import (
	"errors"
	"testing"
	"time"
)

var (
	t0 = time.Date(2026, 10, 24, 9, 0, 0, 0, time.UTC)
	t1 = t0.Add(time.Hour)
)

func TestNewTask(t *testing.T) {
	tests := []struct {
		name      string
		title     string
		wantTitle string
		wantErr   error
	}{
		{"plain title", "Buy milk", "Buy milk", nil},
		{"trims whitespace", "  Buy milk \n", "Buy milk", nil},
		{"empty title", "", "", ErrTitleRequired},
		{"whitespace-only title", " \t\n", "", ErrTitleRequired},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			task, err := NewTask(tt.title, "notes", t0)
			if !errors.Is(err, tt.wantErr) {
				t.Fatalf("err = %v, want %v", err, tt.wantErr)
			}
			if err != nil {
				return
			}
			if task.Title != tt.wantTitle {
				t.Errorf("title = %q, want %q", task.Title, tt.wantTitle)
			}
			if task.Description != "notes" {
				t.Errorf("description = %q, want %q", task.Description, "notes")
			}
			if task.Status != StatusOpen {
				t.Errorf("status = %q, want %q", task.Status, StatusOpen)
			}
			if !task.CreatedAt.Equal(t0) || !task.UpdatedAt.Equal(t0) {
				t.Errorf("timestamps = %v, %v, want %v", task.CreatedAt, task.UpdatedAt, t0)
			}
		})
	}
}

func TestTimestampsAreUTCMicroseconds(t *testing.T) {
	task, err := NewTask("Buy milk", "", t0.Add(1500*time.Nanosecond))
	if err != nil {
		t.Fatal(err)
	}
	if want := t0.Add(time.Microsecond); !task.CreatedAt.Equal(want) {
		t.Errorf("created_at = %v, want %v", task.CreatedAt, want)
	}
}

func TestNewTaskStoresUTC(t *testing.T) {
	london, err := time.LoadLocation("Europe/London")
	if err != nil {
		t.Skip("no tzdata:", err)
	}
	task, err := NewTask("Buy milk", "", t0.In(london))
	if err != nil {
		t.Fatal(err)
	}
	if task.CreatedAt.Location() != time.UTC {
		t.Errorf("created_at location = %v, want UTC", task.CreatedAt.Location())
	}
}

func TestEdit(t *testing.T) {
	tests := []struct {
		name      string
		title     string
		wantTitle string
		wantDesc  string
		wantErr   error
	}{
		{"changes both", "Buy oat milk", "Buy oat milk", "new notes", nil},
		{"trims whitespace", "  Buy oat milk ", "Buy oat milk", "new notes", nil},
		{"blank title keeps old values", "  ", "Buy milk", "notes", ErrTitleRequired},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			task, _ := NewTask("Buy milk", "notes", t0)
			err := task.Edit(tt.title, "new notes", nil, nil, t1)
			if !errors.Is(err, tt.wantErr) {
				t.Fatalf("err = %v, want %v", err, tt.wantErr)
			}
			if task.Title != tt.wantTitle || task.Description != tt.wantDesc {
				t.Errorf("got %q/%q, want %q/%q", task.Title, task.Description, tt.wantTitle, tt.wantDesc)
			}
			wantUpdated := t1
			if err != nil {
				wantUpdated = t0
			}
			if !task.UpdatedAt.Equal(wantUpdated) {
				t.Errorf("updated_at = %v, want %v", task.UpdatedAt, wantUpdated)
			}
		})
	}
}

// TestStatusAndListChanges covers the spec's Keys table: what each action
// does to an open, done and dropped task, and when it does nothing.
func TestStatusAndListChanges(t *testing.T) {
	complete := func(t *Task) { t.Complete(t1) }
	drop := func(t *Task) { t.Drop(t1) }
	reopen := func(t *Task) { t.Reopen(t1) }
	moveTo := func(l List) func(*Task) {
		return func(t *Task) {
			if err := t.Move(l, t1); err != nil {
				panic(err)
			}
		}
	}

	tests := []struct {
		name          string
		start         Status
		act           func(*Task)
		wantStatus    Status
		wantList      List
		wantCompleted bool
		wantUpdated   time.Time
	}{
		{"complete open task", StatusOpen, complete, StatusDone, ListNext, true, t1},
		{"drop open task", StatusOpen, drop, StatusDropped, ListNext, false, t1},
		{"reopen open task does nothing", StatusOpen, reopen, StatusOpen, ListNext, false, t0},
		{"move open task", StatusOpen, moveTo(ListWaiting), StatusOpen, ListWaiting, false, t1},
		{"move open task to its own list does nothing", StatusOpen, moveTo(ListNext), StatusOpen, ListNext, false, t0},

		{"complete done task does nothing", StatusDone, complete, StatusDone, ListNext, true, t0},
		{"drop done task does nothing", StatusDone, drop, StatusDone, ListNext, true, t0},
		{"reopen done task", StatusDone, reopen, StatusOpen, ListNext, false, t1},
		{"move done task does nothing", StatusDone, moveTo(ListWaiting), StatusDone, ListNext, true, t0},

		{"complete dropped task does nothing", StatusDropped, complete, StatusDropped, ListNext, false, t0},
		{"drop dropped task does nothing", StatusDropped, drop, StatusDropped, ListNext, false, t0},
		{"restore dropped task", StatusDropped, reopen, StatusOpen, ListNext, false, t1},
		{"move dropped task does nothing", StatusDropped, moveTo(ListWaiting), StatusDropped, ListNext, false, t0},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			task, _ := NewTask("Buy milk", "", t0)
			task.List = ListNext
			task.Status = tt.start
			if tt.start == StatusDone {
				completed := t0
				task.CompletedAt = &completed
			}

			tt.act(&task)

			if task.Status != tt.wantStatus {
				t.Errorf("status = %q, want %q", task.Status, tt.wantStatus)
			}
			if task.List != tt.wantList {
				t.Errorf("list = %q, want %q", task.List, tt.wantList)
			}
			if (task.CompletedAt != nil) != tt.wantCompleted {
				t.Errorf("completed_at = %v, want set = %v", task.CompletedAt, tt.wantCompleted)
			}
			if !task.UpdatedAt.Equal(tt.wantUpdated) {
				t.Errorf("updated_at = %v, want %v", task.UpdatedAt, tt.wantUpdated)
			}
		})
	}
}

func TestMoveToUnknownList(t *testing.T) {
	for _, status := range []Status{StatusOpen, StatusDone, StatusDropped} {
		t.Run(string(status), func(t *testing.T) {
			task, _ := NewTask("Buy milk", "", t0)
			task.Status = status
			if err := task.Move("completed", t1); !errors.Is(err, ErrInvalidList) {
				t.Fatalf("err = %v, want %v", err, ErrInvalidList)
			}
			if task.List != ListInbox || !task.UpdatedAt.Equal(t0) {
				t.Errorf("task changed: list %q, updated_at %v", task.List, task.UpdatedAt)
			}
		})
	}
}

func TestNewTaskIsInInbox(t *testing.T) {
	task, err := NewTask("Buy milk", "", t0)
	if err != nil {
		t.Fatal(err)
	}
	if task.List != ListInbox {
		t.Errorf("list = %q, want %q", task.List, ListInbox)
	}
}

func TestEditFrozenTask(t *testing.T) {
	for _, status := range []Status{StatusDone, StatusDropped} {
		t.Run(string(status), func(t *testing.T) {
			task, _ := NewTask("Buy milk", "", t0)
			task.Status = status
			if err := task.Edit("Buy oat milk", "", nil, nil, t1); err != nil {
				t.Fatal(err)
			}
			if task.Title != "Buy oat milk" || task.Status != status {
				t.Errorf("got %q (%s), want %q (%s)", task.Title, task.Status, "Buy oat milk", status)
			}
		})
	}
}

func TestParseList(t *testing.T) {
	tests := []struct {
		in      string
		want    List
		wantErr error
	}{
		{"inbox", ListInbox, nil},
		{"next", ListNext, nil},
		{"waiting", ListWaiting, nil},
		{"someday", ListSomeday, nil},
		{"completed", "", ErrInvalidList},
		{"dropped", "", ErrInvalidList},
		{"Inbox", "", ErrInvalidList},
		{"", "", ErrInvalidList},
	}
	for _, tt := range tests {
		t.Run(tt.in, func(t *testing.T) {
			got, err := ParseList(tt.in)
			if !errors.Is(err, tt.wantErr) {
				t.Fatalf("err = %v, want %v", err, tt.wantErr)
			}
			if got != tt.want {
				t.Errorf("list = %q, want %q", got, tt.want)
			}
		})
	}
}

func timePtr(t time.Time) *time.Time { return &t }

func TestRevert(t *testing.T) {
	t2 := t1.Add(time.Hour)
	open := func(l List, updated time.Time) State {
		return State{Status: StatusOpen, List: l, UpdatedAt: updated}
	}
	done := func(l List, completed, updated time.Time) State {
		return State{Status: StatusDone, List: l, CompletedAt: timePtr(completed), UpdatedAt: updated}
	}
	dropped := func(l List, dropped, updated time.Time) State {
		return State{Status: StatusDropped, List: l, DroppedAt: timePtr(dropped), UpdatedAt: updated}
	}

	tests := []struct {
		name     string
		from, to State
	}{
		{"undo a move", open(ListWaiting, t2), open(ListInbox, t0)},
		{"redo a move", open(ListInbox, t0), open(ListWaiting, t2)},
		{"undo a complete", done(ListNext, t2, t2), open(ListNext, t0)},
		{"redo a complete keeps the first completed time", open(ListNext, t0), done(ListNext, t1, t1)},
		{"undo a drop", dropped(ListSomeday, t2, t2), open(ListSomeday, t0)},
		{"undo a reopen", open(ListNext, t2), done(ListNext, t0, t1)},
		{"undo a restore", open(ListWaiting, t2), dropped(ListWaiting, t0, t1)},
		{"redo a drop keeps the first dropped time", open(ListNext, t0), dropped(ListNext, t1, t1)},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			task := Task{Title: "Buy milk", Status: tt.from.Status, List: tt.from.List,
				CompletedAt: tt.from.CompletedAt, DroppedAt: tt.from.DroppedAt, UpdatedAt: tt.from.UpdatedAt}

			if err := task.Revert(tt.from, tt.to); err != nil {
				t.Fatalf("err = %v", err)
			}

			if got := task.State(); !got.Equal(tt.to) {
				t.Errorf("state = %+v, want %+v", got, tt.to)
			}
		})
	}
}

func TestRevertRefusesChangedTask(t *testing.T) {
	from := State{Status: StatusDone, List: ListNext, CompletedAt: timePtr(t1), UpdatedAt: t1}
	to := State{Status: StatusOpen, List: ListNext, UpdatedAt: t0}

	tests := []struct {
		name   string
		change func(*Task)
	}{
		{"status differs", func(t *Task) { t.Status = StatusDropped; t.CompletedAt = nil }},
		{"list differs", func(t *Task) { t.List = ListWaiting }},
		{"completed time differs", func(t *Task) { t.CompletedAt = timePtr(t0) }},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			task := Task{Title: "Buy milk", Status: from.Status, List: from.List,
				CompletedAt: from.CompletedAt, UpdatedAt: from.UpdatedAt}
			tt.change(&task)
			before := task

			err := task.Revert(from, to)

			if !errors.Is(err, ErrChanged) {
				t.Fatalf("err = %v, want %v", err, ErrChanged)
			}
			if !task.State().Equal(before.State()) {
				t.Errorf("task changed: %+v, want %+v", task.State(), before.State())
			}
		})
	}
}

func TestRevertKeepsLaterEdit(t *testing.T) {
	t2 := t1.Add(time.Hour)
	from := State{Status: StatusDropped, List: ListNext, DroppedAt: timePtr(t1), UpdatedAt: t1}
	to := State{Status: StatusOpen, List: ListNext, UpdatedAt: t0}
	task := Task{Title: "Buy milk", Status: from.Status, List: from.List, DroppedAt: from.DroppedAt, UpdatedAt: from.UpdatedAt}
	if err := task.Edit("Buy oat milk", "", nil, nil, t2); err != nil {
		t.Fatal(err)
	}

	if err := task.Revert(from, to); err != nil {
		t.Fatalf("err = %v", err)
	}

	if task.Status != StatusOpen || task.List != ListNext {
		t.Errorf("status, list = %q, %q, want open, next", task.Status, task.List)
	}
	if task.Title != "Buy oat milk" {
		t.Errorf("title = %q, want the edit kept", task.Title)
	}
	if !task.UpdatedAt.Equal(t2) {
		t.Errorf("updated_at = %v, want the edit's %v", task.UpdatedAt, t2)
	}
}

func TestRevertRefusesInvalidState(t *testing.T) {
	from := State{Status: StatusOpen, List: ListNext, UpdatedAt: t1}
	tests := []struct {
		name string
		to   State
	}{
		{"unknown status", State{Status: "archived", List: ListNext, UpdatedAt: t0}},
		{"unknown list", State{Status: StatusOpen, List: "later", UpdatedAt: t0}},
		{"done without a completed time", State{Status: StatusDone, List: ListNext, UpdatedAt: t0}},
		{"open with a completed time", State{Status: StatusOpen, List: ListNext, CompletedAt: timePtr(t0), UpdatedAt: t0}},
		{"dropped with a completed time", State{Status: StatusDropped, List: ListNext, CompletedAt: timePtr(t0), DroppedAt: timePtr(t0), UpdatedAt: t0}},
		{"dropped without a dropped time", State{Status: StatusDropped, List: ListNext, UpdatedAt: t0}},
		{"zero dropped time", State{Status: StatusDropped, List: ListNext, DroppedAt: &time.Time{}, UpdatedAt: t0}},
		{"open with a dropped time", State{Status: StatusOpen, List: ListNext, DroppedAt: timePtr(t0), UpdatedAt: t0}},
		{"done with a dropped time", State{Status: StatusDone, List: ListNext, CompletedAt: timePtr(t0), DroppedAt: timePtr(t0), UpdatedAt: t0}},
		{"no updated time", State{Status: StatusOpen, List: ListInbox}},
		{"zero completed time", State{Status: StatusDone, List: ListNext, CompletedAt: &time.Time{}, UpdatedAt: t0}},
		{"done in another list", State{Status: StatusDone, List: ListWaiting, CompletedAt: timePtr(t0), UpdatedAt: t0}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			task := Task{Title: "Buy milk", Status: from.Status, List: from.List, UpdatedAt: from.UpdatedAt}

			err := task.Revert(from, tt.to)

			if !errors.Is(err, ErrInvalidState) {
				t.Fatalf("err = %v, want %v", err, ErrInvalidState)
			}
			if !task.State().Equal(from) {
				t.Errorf("task changed: %+v", task.State())
			}
		})
	}
}

func TestDroppedTime(t *testing.T) {
	task, _ := NewTask("Buy milk", "", t0)
	task.Drop(t1)
	dropped := task.State()
	if task.DroppedAt == nil || !task.DroppedAt.Equal(t1) {
		t.Fatalf("after dropping, dropped_at = %v, want %v", task.DroppedAt, t1)
	}

	task.Reopen(t1.Add(time.Hour))
	if task.DroppedAt != nil {
		t.Errorf("after restoring, dropped_at = %v, want none", task.DroppedAt)
	}

	if err := task.Revert(task.State(), dropped); err != nil {
		t.Fatal(err)
	}
	if task.DroppedAt == nil || !task.DroppedAt.Equal(t1) {
		t.Errorf("after undoing the restore, dropped_at = %v, want %v", task.DroppedAt, t1)
	}
}

func TestRevertRefusesChangedDroppedTime(t *testing.T) {
	from := State{Status: StatusDropped, List: ListNext, DroppedAt: timePtr(t0), UpdatedAt: t0}
	task := Task{Status: StatusDropped, List: ListNext, DroppedAt: timePtr(t1), UpdatedAt: t1}
	to := State{Status: StatusOpen, List: ListNext, UpdatedAt: t0}
	if err := task.Revert(from, to); !errors.Is(err, ErrChanged) {
		t.Fatalf("err = %v, want %v", err, ErrChanged)
	}
	if task.Status != StatusDropped || !task.DroppedAt.Equal(t1) {
		t.Errorf("task changed: %+v", task.State())
	}
}

func TestChangesKeepDates(t *testing.T) {
	doAt, dueAt := datePtr("2027-03-05"), datePtr("2027-03-09")
	t2 := t1.Add(time.Hour)
	tests := []struct {
		name   string
		start  func(*Task)
		change func(*Task) error
	}{
		{"complete", func(*Task) {}, func(t *Task) error { t.Complete(t2); return nil }},
		{"drop", func(*Task) {}, func(t *Task) error { t.Drop(t2); return nil }},
		{"reopen", func(t *Task) { t.Complete(t1) }, func(t *Task) error { t.Reopen(t2); return nil }},
		{"restore", func(t *Task) { t.Drop(t1) }, func(t *Task) error { t.Reopen(t2); return nil }},
		{"move", func(*Task) {}, func(t *Task) error { return t.Move(ListWaiting, t2) }},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			task, _ := NewTask("Book MOT", "", t0)
			task.DoAt, task.DueAt = doAt, dueAt
			tt.start(&task)
			check := func(step string) {
				t.Helper()
				if !sameDate(task.DoAt, doAt) || !sameDate(task.DueAt, dueAt) {
					t.Errorf("%s: dates = %v, %v, want unchanged", step, task.DoAt, task.DueAt)
				}
			}
			before := task.State()
			if err := tt.change(&task); err != nil {
				t.Fatal(err)
			}
			check("done")
			after := task.State()
			if err := task.Revert(after, before); err != nil {
				t.Fatal(err)
			}
			check("undone")
			if err := task.Revert(before, after); err != nil {
				t.Fatal(err)
			}
			check("redone")
		})
	}
}
