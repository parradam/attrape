package store

import (
	"context"
	"errors"
	"path/filepath"
	"reflect"
	"slices"
	"testing"
	"time"

	"github.com/parradam/attrape/internal/domain"
)

// today is Monday 1 March 2027, as in the 001d spec.
const today = domain.Date("2027-03-01")

var t0 = time.Date(2026, 10, 24, 9, 0, 0, 0, time.UTC)

func openTest(t *testing.T) *Store {
	t.Helper()
	s, err := Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := s.Close(); err != nil {
			t.Error(err)
		}
	})
	return s
}

func create(t *testing.T, s *Store, title string, at time.Time, edit func(*domain.Task)) domain.Task {
	t.Helper()
	task, err := domain.NewTask(title, "", at)
	if err != nil {
		t.Fatal(err)
	}
	if edit != nil {
		edit(&task)
	}
	if err := s.CreateTask(context.Background(), &task); err != nil {
		t.Fatal(err)
	}
	return task
}

func TestTaskRoundTrip(t *testing.T) {
	s := openTest(t)
	ctx := context.Background()

	created := create(t, s, "Buy milk", t0.Add(123456789*time.Nanosecond), nil)
	if created.ID == 0 {
		t.Fatal("ID not set")
	}

	got, err := s.GetTask(ctx, created.ID)
	if err != nil {
		t.Fatal(err)
	}
	if got.Title != "Buy milk" || got.Status != domain.StatusOpen || got.List != domain.ListInbox {
		t.Errorf("got %+v", got)
	}
	if !got.CreatedAt.Equal(created.CreatedAt) {
		t.Errorf("created_at = %v, want %v", got.CreatedAt, created.CreatedAt)
	}

	if err := got.Edit("Buy oat milk", "semi-skimmed", nil, nil, t0.Add(time.Hour)); err != nil {
		t.Fatal(err)
	}
	if err := got.Move(domain.ListWaiting, t0.Add(time.Hour)); err != nil {
		t.Fatal(err)
	}
	got.Complete(t0.Add(time.Hour))
	if err := s.UpdateTask(ctx, got); err != nil {
		t.Fatal(err)
	}

	again, err := s.GetTask(ctx, created.ID)
	if err != nil {
		t.Fatal(err)
	}
	if again.Title != "Buy oat milk" || again.Description != "semi-skimmed" ||
		again.Status != domain.StatusDone || again.List != domain.ListWaiting {
		t.Errorf("after update got %+v", again)
	}
	if again.CompletedAt == nil || !again.CompletedAt.Equal(t0.Add(time.Hour)) {
		t.Errorf("completed_at = %v", again.CompletedAt)
	}
}

func TestTaskNotFound(t *testing.T) {
	s := openTest(t)
	ctx := context.Background()

	if _, err := s.GetTask(ctx, 999); !errors.Is(err, ErrNotFound) {
		t.Errorf("GetTask err = %v, want ErrNotFound", err)
	}
	if err := s.UpdateTask(ctx, domain.Task{ID: 999, CreatedAt: t0, UpdatedAt: t0}); !errors.Is(err, ErrNotFound) {
		t.Errorf("UpdateTask err = %v, want ErrNotFound", err)
	}
}

func titles(tasks []domain.Task) []string {
	got := []string{}
	for _, task := range tasks {
		got = append(got, task.Title)
	}
	return got
}

func assertTitles(t *testing.T, view string, tasks []domain.Task, err error, want ...string) {
	t.Helper()
	if err != nil {
		t.Fatalf("%s: %v", view, err)
	}
	if tasks == nil {
		t.Errorf("%s = nil, want a non-nil slice so it encodes as []", view)
	}
	if want == nil {
		want = []string{}
	}
	if got := titles(tasks); !slices.Equal(got, want) {
		t.Errorf("%s = %v, want %v", view, got, want)
	}
}

func moveTo(l domain.List) func(*domain.Task) {
	return func(t *domain.Task) {
		if err := t.Move(l, t0); err != nil {
			panic(err)
		}
	}
}

func TestListOpen(t *testing.T) {
	s := openTest(t)
	ctx := context.Background()

	// Created out of order to check sorting by created_at.
	create(t, s, "inbox second", t0.Add(2*time.Minute), nil)
	create(t, s, "inbox first", t0.Add(time.Minute), nil)
	create(t, s, "inbox done", t0, func(t *domain.Task) { t.Complete(t0) })
	create(t, s, "inbox dropped", t0, func(t *domain.Task) { t.Drop(t0) })
	create(t, s, "next", t0, moveTo(domain.ListNext))
	create(t, s, "waiting", t0, moveTo(domain.ListWaiting))
	create(t, s, "someday", t0, moveTo(domain.ListSomeday))
	create(t, s, "inbox third", t0.Add(3*time.Minute), nil)

	tasks, err := s.ListOpen(ctx, domain.ListInbox, today)
	assertTitles(t, "inbox", tasks, err, "inbox first", "inbox second", "inbox third")
	tasks, err = s.ListOpen(ctx, domain.ListNext, today)
	assertTitles(t, "next", tasks, err, "next")
	tasks, err = s.ListOpen(ctx, domain.ListWaiting, today)
	assertTitles(t, "waiting", tasks, err, "waiting")
	tasks, err = s.ListOpen(ctx, domain.ListSomeday, today)
	assertTitles(t, "someday", tasks, err, "someday")
}

func TestListCompleted(t *testing.T) {
	s := openTest(t)
	at := func(m int) func(*domain.Task) {
		return func(t *domain.Task) { t.Complete(t0.Add(time.Duration(m) * time.Minute)) }
	}

	create(t, s, "completed second", t0, at(2))
	create(t, s, "completed third", t0, at(3))
	create(t, s, "completed first", t0, at(1))
	create(t, s, "open", t0, nil)
	create(t, s, "dropped", t0, func(t *domain.Task) { t.Drop(t0) })

	tasks, err := s.ListCompleted(context.Background())
	assertTitles(t, "completed", tasks, err, "completed third", "completed second", "completed first")
}

func TestListDropped(t *testing.T) {
	s := openTest(t)
	ctx := context.Background()
	at := func(m int) func(*domain.Task) {
		return func(t *domain.Task) { t.Drop(t0.Add(time.Duration(m) * time.Minute)) }
	}

	create(t, s, "dropped second", t0, at(2))
	first := create(t, s, "dropped first", t0, at(1))
	create(t, s, "dropped third", t0, at(3))
	create(t, s, "open", t0, nil)
	create(t, s, "done", t0, func(t *domain.Task) { t.Complete(t0) })

	tasks, err := s.ListDropped(ctx)
	assertTitles(t, "dropped", tasks, err, "dropped third", "dropped second", "dropped first")

	// Editing a dropped task leaves it in place.
	if err := first.Edit("dropped first, edited", "", nil, nil, t0.Add(time.Hour)); err != nil {
		t.Fatal(err)
	}
	if err := s.UpdateTask(ctx, first); err != nil {
		t.Fatal(err)
	}
	tasks, err = s.ListDropped(ctx)
	assertTitles(t, "dropped after edit", tasks, err, "dropped third", "dropped second", "dropped first, edited")
}

// Every task appears in exactly one view.
func TestEveryTaskInOneView(t *testing.T) {
	s := openTest(t)
	ctx := context.Background()

	lists := []domain.List{domain.ListInbox, domain.ListNext, domain.ListWaiting, domain.ListSomeday}
	statuses := map[string]func(*domain.Task){
		"open":    func(*domain.Task) {},
		"done":    func(t *domain.Task) { t.Complete(t0) },
		"dropped": func(t *domain.Task) { t.Drop(t0) },
	}
	want := map[int64]bool{}
	for _, l := range lists {
		for name, status := range statuses {
			task := create(t, s, string(l)+" "+name, t0, func(t *domain.Task) {
				moveTo(l)(t)
				status(t)
			})
			want[task.ID] = true
		}
	}

	seen := map[int64]int{}
	count := func(tasks []domain.Task, err error) {
		if err != nil {
			t.Fatal(err)
		}
		for _, task := range tasks {
			seen[task.ID]++
		}
	}
	for _, l := range lists {
		count(s.ListOpen(ctx, l, today))
	}
	count(s.ListCompleted(ctx))
	count(s.ListDropped(ctx))

	for id := range want {
		if seen[id] != 1 {
			t.Errorf("task %d appears in %d views, want 1", id, seen[id])
		}
	}
}

func TestListsEmpty(t *testing.T) {
	s := openTest(t)
	ctx := context.Background()

	tasks, err := s.ListOpen(ctx, domain.ListInbox, today)
	assertTitles(t, "inbox", tasks, err)
	tasks, err = s.ListCompleted(ctx)
	assertTitles(t, "completed", tasks, err)
	tasks, err = s.ListDropped(ctx)
	assertTitles(t, "dropped", tasks, err)
}

func TestDatesRoundTrip(t *testing.T) {
	s := openTest(t)
	do, due := domain.Date("2027-03-05"), domain.Date("2027-03-09")
	tests := []struct {
		name        string
		doAt, dueAt *domain.Date
	}{
		{"both", &do, &due},
		{"only Do", &do, nil},
		{"only Due", nil, &due},
		{"neither", nil, nil},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			check := func(step string, id int64) domain.Task {
				t.Helper()
				got, err := s.GetTask(context.Background(), id)
				if err != nil {
					t.Fatal(err)
				}
				if !reflect.DeepEqual(got.DoAt, tt.doAt) || !reflect.DeepEqual(got.DueAt, tt.dueAt) {
					t.Errorf("%s: dates = %v, %v, want %v, %v", step, got.DoAt, got.DueAt, tt.doAt, tt.dueAt)
				}
				return got
			}
			created := create(t, s, "dated", t0, func(t *domain.Task) { t.DoAt, t.DueAt = tt.doAt, tt.dueAt })
			check("created", created.ID)

			other := create(t, s, "edited", t0, nil)
			other.DoAt, other.DueAt = tt.doAt, tt.dueAt
			if err := s.UpdateTask(context.Background(), other); err != nil {
				t.Fatal(err)
			}
			check("updated", other.ID)
		})
	}
}

func withDates(l domain.List, do, due domain.Date) func(*domain.Task) {
	return func(t *domain.Task) {
		t.List = l
		if do != "" {
			t.DoAt = &do
		}
		if due != "" {
			t.DueAt = &due
		}
	}
}

func TestOpenOrderByDoDate(t *testing.T) {
	for _, l := range []domain.List{domain.ListInbox, domain.ListNext, domain.ListWaiting, domain.ListSomeday} {
		t.Run(string(l), func(t *testing.T) {
			s := openTest(t)
			ctx := context.Background()
			create(t, s, "next week", t0, withDates(l, "2027-03-08", ""))
			create(t, s, "tomorrow", t0, withDates(l, "2027-03-02", ""))
			create(t, s, "none, newer", t0.Add(2*time.Minute), withDates(l, "", "2027-03-01"))
			create(t, s, "none, older", t0.Add(time.Minute), withDates(l, "", ""))
			create(t, s, "today", t0, withDates(l, "2027-03-01", ""))
			create(t, s, "yesterday", t0, withDates(l, "2027-02-28", ""))

			tasks, err := s.ListOpen(ctx, l, today)
			assertTitles(t, "today", tasks, err,
				"yesterday", "today", "none, older", "none, newer", "tomorrow", "next week")
			tasks, err = s.ListOpen(ctx, l, "2027-03-02")
			assertTitles(t, "a day later", tasks, err,
				"yesterday", "today", "tomorrow", "none, older", "none, newer", "next week")
		})
	}
}

func TestListDated(t *testing.T) {
	s := openTest(t)
	create(t, s, "do", t0, withDates(domain.ListNext, "2027-03-08", ""))
	create(t, s, "due", t0, withDates(domain.ListInbox, "", "2027-03-08"))
	create(t, s, "no dates", t0, nil)
	create(t, s, "done", t0, func(t *domain.Task) {
		withDates(domain.ListNext, "2027-03-08", "")(t)
		t.Complete(t0)
	})
	tasks, err := s.ListDated(context.Background())
	slices.SortFunc(tasks, func(a, b domain.Task) int { return int(a.ID - b.ID) })
	assertTitles(t, "dated", tasks, err, "do", "due")
}
