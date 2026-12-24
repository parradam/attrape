package httpapi

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/parradam/attrape/internal/domain"
	"github.com/parradam/attrape/internal/store"
)

func newTestHandler(t *testing.T) http.Handler {
	t.Helper()
	return newTestHandlerAt(t, time.UTC, time.Now)
}

// newTestHandlerAt sets the server's timezone and clock.
func newTestHandlerAt(t *testing.T, loc *time.Location, now func() time.Time) http.Handler {
	t.Helper()
	st, err := store.Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := st.Close(); err != nil {
			t.Error(err)
		}
	})
	return New(st, fstest.MapFS{"index.html": {Data: []byte("<html>app</html>")}}, loc, now)
}

func do(t *testing.T, h http.Handler, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(body)))
	return rec
}

func decodeTask(t *testing.T, rec *httptest.ResponseRecorder) domain.Task {
	t.Helper()
	var task domain.Task
	if err := json.NewDecoder(rec.Body).Decode(&task); err != nil {
		t.Fatalf("decoding %q: %v", rec.Body.String(), err)
	}
	return task
}

func TestHealth(t *testing.T) {
	rec := do(t, newTestHandler(t), http.MethodGet, "/healthz", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusOK)
	}
}

func TestStatusCodes(t *testing.T) {
	tests := []struct {
		name   string
		method string
		path   string
		body   string
		want   int
	}{
		{"create", http.MethodPost, "/api/tasks", `{"title":"Buy milk"}`, http.StatusCreated},
		{"create with blank title", http.MethodPost, "/api/tasks", `{"title":"  "}`, http.StatusBadRequest},
		{"create with no title", http.MethodPost, "/api/tasks", `{}`, http.StatusBadRequest},
		{"create with bad JSON", http.MethodPost, "/api/tasks", `{`, http.StatusBadRequest},
		{"edit", http.MethodPatch, "/api/tasks/1", `{"title":"Buy oat milk"}`, http.StatusOK},
		{"edit with blank title", http.MethodPatch, "/api/tasks/1", `{"title":""}`, http.StatusBadRequest},
		{"edit description only", http.MethodPatch, "/api/tasks/1", `{"description":"notes"}`, http.StatusOK},
		{"edit missing task", http.MethodPatch, "/api/tasks/999", `{"title":"x"}`, http.StatusNotFound},
		{"edit bad id", http.MethodPatch, "/api/tasks/abc", `{"title":"x"}`, http.StatusNotFound},
		{"complete", http.MethodPost, "/api/tasks/1/complete", "", http.StatusOK},
		{"complete missing task", http.MethodPost, "/api/tasks/999/complete", "", http.StatusNotFound},
		{"reopen", http.MethodPost, "/api/tasks/1/reopen", "", http.StatusOK},
		{"reopen missing task", http.MethodPost, "/api/tasks/999/reopen", "", http.StatusNotFound},
		{"drop", http.MethodPost, "/api/tasks/1/drop", "", http.StatusOK},
		{"drop missing task", http.MethodPost, "/api/tasks/999/drop", "", http.StatusNotFound},
		{"move", http.MethodPost, "/api/tasks/1/move", `{"list":"next"}`, http.StatusOK},
		{"move to own list", http.MethodPost, "/api/tasks/1/move", `{"list":"inbox"}`, http.StatusOK},
		{"move to unknown list", http.MethodPost, "/api/tasks/1/move", `{"list":"completed"}`, http.StatusBadRequest},
		{"move with no list", http.MethodPost, "/api/tasks/1/move", `{}`, http.StatusBadRequest},
		{"move with bad JSON", http.MethodPost, "/api/tasks/1/move", `{`, http.StatusBadRequest},
		{"move missing task", http.MethodPost, "/api/tasks/999/move", `{"list":"next"}`, http.StatusNotFound},
		{"inbox view", http.MethodGet, "/api/views/inbox", "", http.StatusOK},
		{"next view", http.MethodGet, "/api/views/next", "", http.StatusOK},
		{"waiting view", http.MethodGet, "/api/views/waiting", "", http.StatusOK},
		{"someday view", http.MethodGet, "/api/views/someday", "", http.StatusOK},
		{"completed view", http.MethodGet, "/api/views/completed", "", http.StatusOK},
		{"dropped view", http.MethodGet, "/api/views/dropped", "", http.StatusOK},
		{"today view", http.MethodGet, "/api/views/today", "", http.StatusOK},
		{"upcoming view", http.MethodGet, "/api/views/upcoming", "", http.StatusOK},
		{"unknown view", http.MethodGet, "/api/views/tomorrow", "", http.StatusNotFound},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			h := newTestHandler(t)
			if rec := do(t, h, http.MethodPost, "/api/tasks", `{"title":"Buy milk"}`); rec.Code != http.StatusCreated {
				t.Fatalf("setup: status = %d", rec.Code)
			}

			rec := do(t, h, tt.method, tt.path, tt.body)
			if rec.Code != tt.want {
				t.Errorf("status = %d, want %d (body %s)", rec.Code, tt.want, rec.Body.String())
			}
			if ct := rec.Header().Get("Content-Type"); ct != "application/json" {
				t.Errorf("Content-Type = %q, want application/json", ct)
			}
		})
	}
}

func TestInboxFlow(t *testing.T) {
	h := newTestHandler(t)

	first := decodeTask(t, do(t, h, http.MethodPost, "/api/tasks", `{"title":" Buy milk ","description":"semi-skimmed"}`))
	if first.Title != "Buy milk" || first.Description != "semi-skimmed" || first.Status != domain.StatusOpen {
		t.Errorf("created %+v", first)
	}
	do(t, h, http.MethodPost, "/api/tasks", `{"title":"Call the bank"}`)

	edited := decodeTask(t, do(t, h, http.MethodPatch, "/api/tasks/1", `{"title":"Buy oat milk"}`))
	if edited.Title != "Buy oat milk" || edited.Description != "semi-skimmed" {
		t.Errorf("edited %+v, want new title and unchanged description", edited)
	}

	done := decodeTask(t, do(t, h, http.MethodPost, "/api/tasks/2/complete", ""))
	if done.Status != domain.StatusDone || done.CompletedAt == nil {
		t.Errorf("completed %+v", done)
	}

	if got := viewTitles(t, h, "inbox"); !slices.Equal(got, []string{"Buy oat milk"}) {
		t.Errorf("inbox = %v, want only the open task", got)
	}

	reopened := decodeTask(t, do(t, h, http.MethodPost, "/api/tasks/2/reopen", ""))
	if reopened.Status != domain.StatusOpen || reopened.CompletedAt != nil {
		t.Errorf("reopened %+v", reopened)
	}
}

// viewBody and datedTask are the JSON the API sends.
type viewBody struct {
	Today domain.Date `json:"today"`
	Tasks []datedTask `json:"tasks"`
}

type datedTask struct {
	domain.Task
	Dates domain.Dates `json:"dates"`
}

func getView(t *testing.T, h http.Handler, view string) viewBody {
	t.Helper()
	rec := do(t, h, http.MethodGet, "/api/views/"+view, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("view %s: status = %d", view, rec.Code)
	}
	var body viewBody
	if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
		t.Fatalf("view %s: %v", view, err)
	}
	return body
}

func viewTitles(t *testing.T, h http.Handler, view string) []string {
	t.Helper()
	titles := []string{}
	for _, task := range getView(t, h, view).Tasks {
		titles = append(titles, task.Title)
	}
	return titles
}

func TestEmptyViewIsAnArray(t *testing.T) {
	for _, view := range []string{"dropped", "today", "upcoming"} {
		rec := do(t, newTestHandler(t), http.MethodGet, "/api/views/"+view, "")
		if body := rec.Body.String(); !strings.Contains(body, `"tasks":[]`) {
			t.Errorf("%s: body = %s, want tasks to be []", view, body)
		}
	}
}

// TestViewsFlow captures a task, moves it, completes it, drops it and
// restores it, checking which view it's in at each point.
func TestViewsFlow(t *testing.T) {
	h := newTestHandler(t)
	views := func() map[string][]string {
		got := map[string][]string{}
		for _, v := range []string{"inbox", "next", "waiting", "someday", "completed", "dropped"} {
			if titles := viewTitles(t, h, v); len(titles) > 0 {
				got[v] = titles
			}
		}
		return got
	}
	check := func(step string, want map[string][]string) {
		t.Helper()
		got := views()
		if len(got) != len(want) {
			t.Fatalf("%s: views = %v, want %v", step, got, want)
		}
		for v, titles := range want {
			if !slices.Equal(got[v], titles) {
				t.Fatalf("%s: views = %v, want %v", step, got, want)
			}
		}
	}

	task := decodeTask(t, do(t, h, http.MethodPost, "/api/tasks", `{"title":"Buy milk"}`))
	if task.List != domain.ListInbox {
		t.Errorf("new task list = %q, want inbox", task.List)
	}
	check("captured", map[string][]string{"inbox": {"Buy milk"}})

	moved := decodeTask(t, do(t, h, http.MethodPost, "/api/tasks/1/move", `{"list":"waiting"}`))
	if moved.List != domain.ListWaiting {
		t.Errorf("moved list = %q, want waiting", moved.List)
	}
	check("moved", map[string][]string{"waiting": {"Buy milk"}})

	do(t, h, http.MethodPost, "/api/tasks/1/complete", "")
	check("completed", map[string][]string{"completed": {"Buy milk"}})

	// A done task is frozen: dropping or moving it changes nothing.
	done := decodeTask(t, do(t, h, http.MethodPost, "/api/tasks/1/drop", ""))
	if done.Status != domain.StatusDone {
		t.Errorf("dropping a done task: status = %q, want done", done.Status)
	}
	unmoved := decodeTask(t, do(t, h, http.MethodPost, "/api/tasks/1/move", `{"list":"next"}`))
	if unmoved.List != domain.ListWaiting || !unmoved.UpdatedAt.Equal(done.UpdatedAt) {
		t.Errorf("moving a done task changed it: %+v", unmoved)
	}
	check("frozen", map[string][]string{"completed": {"Buy milk"}})

	do(t, h, http.MethodPost, "/api/tasks/1/reopen", "")
	check("reopened", map[string][]string{"waiting": {"Buy milk"}})

	dropped := decodeTask(t, do(t, h, http.MethodPost, "/api/tasks/1/drop", ""))
	if dropped.Status != domain.StatusDropped {
		t.Errorf("dropped status = %q", dropped.Status)
	}
	check("dropped", map[string][]string{"dropped": {"Buy milk"}})

	restored := decodeTask(t, do(t, h, http.MethodPost, "/api/tasks/1/reopen", ""))
	if restored.Status != domain.StatusOpen || restored.List != domain.ListWaiting {
		t.Errorf("restored %+v, want open in waiting", restored)
	}
	check("restored", map[string][]string{"waiting": {"Buy milk"}})
}

// revert asks the server to put task id back from one state to another.
func revert(t *testing.T, h http.Handler, id int64, from, to domain.State) *httptest.ResponseRecorder {
	t.Helper()
	body, err := json.Marshal(map[string]domain.State{"from": from, "to": to})
	if err != nil {
		t.Fatal(err)
	}
	return do(t, h, http.MethodPost, fmt.Sprintf("/api/tasks/%d/revert", id), string(body))
}

func TestRevertComplete(t *testing.T) {
	h := newTestHandler(t)
	do(t, h, http.MethodPost, "/api/tasks", `{"title":"Buy milk"}`)
	before := decodeTask(t, do(t, h, http.MethodPost, "/api/tasks/1/move", `{"list":"next"}`))
	after := decodeTask(t, do(t, h, http.MethodPost, "/api/tasks/1/complete", ""))

	rec := revert(t, h, 1, after.State(), before.State())
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200 (body %s)", rec.Code, rec.Body.String())
	}

	if got := decodeTask(t, rec); !got.State().Equal(before.State()) {
		t.Errorf("state = %+v, want %+v", got.State(), before.State())
	}
	if got := viewTitles(t, h, "next"); !slices.Equal(got, []string{"Buy milk"}) {
		t.Errorf("next = %v, want the task back", got)
	}
	if got := viewTitles(t, h, "completed"); len(got) != 0 {
		t.Errorf("completed = %v, want empty", got)
	}
}

func TestRevertReopenKeepsCompletedOrder(t *testing.T) {
	h := newTestHandler(t)
	for _, title := range []string{"First", "Second", "Third"} {
		do(t, h, http.MethodPost, "/api/tasks", `{"title":"`+title+`"}`)
	}
	var before domain.Task
	for _, id := range []string{"1", "2", "3"} {
		done := decodeTask(t, do(t, h, http.MethodPost, "/api/tasks/"+id+"/complete", ""))
		if id == "2" {
			before = done
		}
	}
	want := viewTitles(t, h, "completed") // Third, Second, First
	after := decodeTask(t, do(t, h, http.MethodPost, "/api/tasks/2/reopen", ""))

	rec := revert(t, h, 2, after.State(), before.State())
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200 (body %s)", rec.Code, rec.Body.String())
	}

	if got := decodeTask(t, rec); got.CompletedAt == nil || !got.CompletedAt.Equal(*before.CompletedAt) {
		t.Errorf("completed_at = %v, want %v", got.CompletedAt, before.CompletedAt)
	}
	if got := viewTitles(t, h, "completed"); !slices.Equal(got, want) {
		t.Errorf("completed = %v, want %v", got, want)
	}
}

func TestRevertStatusCodes(t *testing.T) {
	h := newTestHandler(t)
	created := decodeTask(t, do(t, h, http.MethodPost, "/api/tasks", `{"title":"Buy milk"}`))
	open := created.State()
	done := open
	done.Status = domain.StatusDone
	done.CompletedAt = &open.UpdatedAt
	invalid := open
	invalid.List = "later"

	tests := []struct {
		name     string
		id       int64
		from, to domain.State
		want     int
	}{
		{"task has changed", 1, done, open, http.StatusConflict},
		{"invalid state", 1, open, invalid, http.StatusBadRequest},
		{"missing task", 999, open, done, http.StatusNotFound},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := revert(t, h, tt.id, tt.from, tt.to)
			if rec.Code != tt.want {
				t.Errorf("status = %d, want %d (body %s)", rec.Code, tt.want, rec.Body.String())
			}
			var body struct{ Error string }
			if err := json.NewDecoder(rec.Body).Decode(&body); err != nil || body.Error == "" {
				t.Errorf("body has no error message (err %v)", err)
			}
		})
	}
	if rec := do(t, h, http.MethodPost, "/api/tasks/1/revert", `{`); rec.Code != http.StatusBadRequest {
		t.Errorf("bad JSON: status = %d, want 400", rec.Code)
	}
}

// clock is a time the tests can change.
type clock struct{ t time.Time }

func (c *clock) now() time.Time { return c.t }

// at sets the clock to a time on a day.
func (c *clock) at(day domain.Date, hour int) {
	c.t, _ = time.Parse(time.DateOnly, string(day))
	c.t = c.t.Add(time.Duration(hour) * time.Hour)
}

func dateString(d *domain.Date) string {
	if d == nil {
		return ""
	}
	return string(*d)
}

func TestEditDates(t *testing.T) {
	h := newTestHandler(t)
	do(t, h, http.MethodPost, "/api/tasks", `{"title":"Book MOT"}`)
	steps := []struct {
		name, body string
		code       int
		do, due    string
	}{
		{"set both", `{"do_at":"2027-03-05","due_at":"2027-03-09"}`, http.StatusOK, "2027-03-05", "2027-03-09"},
		{"title only keeps both", `{"title":"Book the MOT"}`, http.StatusOK, "2027-03-05", "2027-03-09"},
		{"clear Do keeps Due", `{"do_at":null}`, http.StatusOK, "", "2027-03-09"},
		{"invalid date changes nothing", `{"title":"Wrong","due_at":"2027-02-30"}`, http.StatusBadRequest, "", "2027-03-09"},
		{"clear Due", `{"due_at":null}`, http.StatusOK, "", ""},
	}
	for _, s := range steps {
		rec := do(t, h, http.MethodPatch, "/api/tasks/1", s.body)
		if rec.Code != s.code {
			t.Fatalf("%s: status = %d, want %d (body %s)", s.name, rec.Code, s.code, rec.Body.String())
		}
		if s.code == http.StatusBadRequest && !strings.Contains(rec.Body.String(), domain.ErrInvalidDate.Error()) {
			t.Errorf("%s: body = %s, want it to explain the date", s.name, rec.Body.String())
		}
		got := getView(t, h, "inbox").Tasks[0]
		if dateString(got.DoAt) != s.do || dateString(got.DueAt) != s.due || got.Title == "Wrong" {
			t.Errorf("%s: title %q, dates = %q, %q, want %q, %q", s.name, got.Title,
				dateString(got.DoAt), dateString(got.DueAt), s.do, s.due)
		}
	}
}

func TestTodayAndUpcomingViews(t *testing.T) {
	c := &clock{}
	c.at("2027-03-01", 9)
	h := newTestHandlerAt(t, time.UTC, c.now)
	do(t, h, http.MethodPost, "/api/tasks", `{"title":"Renew passport"}`)
	do(t, h, http.MethodPost, "/api/tasks/1/move", `{"list":"next"}`)

	var edited datedTask
	rec := do(t, h, http.MethodPatch, "/api/tasks/1", `{"due_at":"2027-03-03"}`)
	if err := json.NewDecoder(rec.Body).Decode(&edited); err != nil {
		t.Fatal(err)
	}
	if d := edited.Dates; !d.DueWarning || !d.InToday || d.DueInDays == nil || *d.DueInDays != 2 ||
		dateString(d.UpcomingOn) != "2027-03-03" {
		t.Errorf("edited dates = %+v", d)
	}

	inViews := func(step string, want ...string) {
		t.Helper()
		got := []string{}
		for _, v := range []string{"inbox", "today", "upcoming", "next", "waiting", "someday"} {
			if len(viewTitles(t, h, v)) > 0 {
				got = append(got, v)
			}
		}
		if !slices.Equal(got, want) {
			t.Errorf("%s: in %v, want %v", step, got, want)
		}
	}
	inViews("due in 2 days", "today", "upcoming", "next")
	do(t, h, http.MethodPost, "/api/tasks/1/move", `{"list":"someday"}`)
	inViews("moved to Someday", "someday")
}

func TestClosedDays(t *testing.T) {
	c := &clock{}
	h := newTestHandlerAt(t, time.UTC, c.now)
	for i, day := range []domain.Date{"2027-02-26", "2027-02-28", "2027-03-01"} {
		c.at(day, 9)
		for j, action := range []string{"complete", "drop"} {
			do(t, h, http.MethodPost, "/api/tasks", fmt.Sprintf(`{"title":"%s %s"}`, action, day))
			do(t, h, http.MethodPost, fmt.Sprintf("/api/tasks/%d/%s", 2*i+j+1, action), "")
		}
	}
	days := func(view string) []string {
		got := []string{}
		for _, task := range getView(t, h, view).Tasks {
			got = append(got, task.Title+" on "+dateString(task.Dates.ClosedOn))
		}
		return got
	}
	want := func(action string) []string {
		return []string{
			action + " 2027-03-01 on 2027-03-01",
			action + " 2027-02-28 on 2027-02-28",
			action + " 2027-02-26 on 2027-02-26",
		}
	}
	if got := days("completed"); !slices.Equal(got, want("complete")) {
		t.Errorf("completed = %v", got)
	}
	if got := days("dropped"); !slices.Equal(got, want("drop")) {
		t.Errorf("dropped = %v", got)
	}

	// Task 4 was dropped on 28 February. Restore it, then undo that.
	before := getView(t, h, "dropped").Tasks[1].State()
	after := decodeTask(t, do(t, h, http.MethodPost, "/api/tasks/4/reopen", ""))
	if rec := revert(t, h, 4, after.State(), before); rec.Code != http.StatusOK {
		t.Fatalf("revert: status = %d (body %s)", rec.Code, rec.Body.String())
	}
	if got := days("dropped"); !slices.Equal(got, want("drop")) {
		t.Errorf("dropped after undoing a restore = %v", got)
	}
}

func TestNewDayInTimezone(t *testing.T) {
	london, err := domain.ParseTimezone("Europe/London")
	if err != nil {
		t.Fatal(err)
	}
	// Midnight on 1 July in London is 23:00 on 30 June in UTC.
	midnight := time.Date(2027, 6, 30, 23, 0, 0, 0, time.UTC)
	c := &clock{midnight.Add(-time.Minute)}
	h := newTestHandlerAt(t, london, c.now)
	do(t, h, http.MethodPost, "/api/tasks", `{"title":"Pay rent"}`)
	do(t, h, http.MethodPatch, "/api/tasks/1", `{"do_at":"2027-07-01"}`)

	if got := getView(t, h, "today"); got.Today != "2027-06-30" || len(got.Tasks) != 0 {
		t.Errorf("before midnight: %+v, want 30 June with no tasks", got)
	}
	c.t = midnight.Add(time.Minute)
	if got := getView(t, h, "today"); got.Today != "2027-07-01" || len(got.Tasks) != 1 {
		t.Errorf("after midnight: %+v, want 1 July with the task", got)
	}
}
