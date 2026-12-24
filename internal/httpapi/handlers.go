// Package httpapi translates HTTP requests to and from the domain.
package httpapi

import (
	"encoding/json"
	"errors"
	"io/fs"
	"log/slog"
	"net/http"
	"strconv"
	"time"

	"github.com/parradam/attrape/internal/domain"
	"github.com/parradam/attrape/internal/store"
)

const maxBodyBytes = 1 << 20

type api struct {
	store *store.Store
	loc   *time.Location
	now   func() time.Time
}

// New returns the application's HTTP handler. static is the built web app, loc
// decides when a day starts and ends, and now is the clock.
func New(st *store.Store, static fs.FS, loc *time.Location, now func() time.Time) http.Handler {
	a := &api{store: st, loc: loc, now: now}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", health)
	mux.HandleFunc("GET /api/views/{view}", a.listView)
	mux.HandleFunc("POST /api/tasks", a.createTask)
	mux.HandleFunc("PATCH /api/tasks/{id}", a.editTask)
	mux.HandleFunc("POST /api/tasks/{id}/complete", a.completeTask)
	mux.HandleFunc("POST /api/tasks/{id}/drop", a.dropTask)
	mux.HandleFunc("POST /api/tasks/{id}/reopen", a.reopenTask)
	mux.HandleFunc("POST /api/tasks/{id}/move", a.moveTask)
	mux.HandleFunc("POST /api/tasks/{id}/revert", a.revertTask)
	mux.Handle("/api/", http.NotFoundHandler())
	mux.Handle("/", spa(static))
	return mux
}

func health(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusOK)
}

// taskResponse is a task as the API sends it, with what its dates mean today.
type taskResponse struct {
	domain.Task
	Dates domain.Dates `json:"dates"`
}

func (a *api) response(t domain.Task, today domain.Date) taskResponse {
	return taskResponse{t, t.DatesOn(today, a.loc)}
}

func (a *api) today() domain.Date {
	return domain.DateOf(a.now(), a.loc)
}

// viewResponse is a view's tasks and the day they were worked out for.
type viewResponse struct {
	Today domain.Date    `json:"today"`
	Tasks []taskResponse `json:"tasks"`
}

// listView returns the tasks in a view: one of the lists, Today, Upcoming,
// Completed or Dropped.
func (a *api) listView(w http.ResponseWriter, r *http.Request) {
	var (
		tasks []domain.Task
		err   error
		today = a.today()
	)
	switch view := r.PathValue("view"); view {
	case "today":
		tasks, err = a.store.ListDated(r.Context())
		tasks = domain.Today(tasks, today)
	case "upcoming":
		tasks, err = a.store.ListDated(r.Context())
		tasks = domain.Upcoming(tasks, today)
	case "completed":
		tasks, err = a.store.ListCompleted(r.Context())
	case "dropped":
		tasks, err = a.store.ListDropped(r.Context())
	default:
		list, parseErr := domain.ParseList(view)
		if parseErr != nil {
			writeError(w, store.ErrNotFound)
			return
		}
		tasks, err = a.store.ListOpen(r.Context(), list, today)
	}
	if err != nil {
		writeError(w, err)
		return
	}
	res := viewResponse{Today: today, Tasks: make([]taskResponse, len(tasks))}
	for i, t := range tasks {
		res.Tasks[i] = a.response(t, today)
	}
	writeJSON(w, http.StatusOK, res)
}

func (a *api) createTask(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Title       string `json:"title"`
		Description string `json:"description"`
	}
	if !decode(w, r, &req) {
		return
	}

	task, err := domain.NewTask(req.Title, req.Description, a.now())
	if err != nil {
		writeError(w, err)
		return
	}
	if err := a.store.CreateTask(r.Context(), &task); err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, a.response(task, a.today()))
}

// optionalDate is a date in a request that can be absent, null or a day.
type optionalDate struct {
	set   bool
	value *domain.Date
}

func (o *optionalDate) UnmarshalJSON(b []byte) error {
	o.set = true
	return json.Unmarshal(b, &o.value)
}

// editTask changes the fields it's sent and keeps the rest. A null date clears
// it.
func (a *api) editTask(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Title       *string      `json:"title"`
		Description *string      `json:"description"`
		DoAt        optionalDate `json:"do_at"`
		DueAt       optionalDate `json:"due_at"`
	}
	if !decode(w, r, &req) {
		return
	}

	a.updateTask(w, r, func(t *domain.Task) error {
		title, description := t.Title, t.Description
		if req.Title != nil {
			title = *req.Title
		}
		if req.Description != nil {
			description = *req.Description
		}
		doAt, dueAt := t.DoAt, t.DueAt
		if req.DoAt.set {
			doAt = req.DoAt.value
		}
		if req.DueAt.set {
			dueAt = req.DueAt.value
		}
		return t.Edit(title, description, doAt, dueAt, a.now())
	})
}

func (a *api) completeTask(w http.ResponseWriter, r *http.Request) {
	a.updateTask(w, r, func(t *domain.Task) error {
		t.Complete(a.now())
		return nil
	})
}

func (a *api) dropTask(w http.ResponseWriter, r *http.Request) {
	a.updateTask(w, r, func(t *domain.Task) error {
		t.Drop(a.now())
		return nil
	})
}

func (a *api) moveTask(w http.ResponseWriter, r *http.Request) {
	var req struct {
		List domain.List `json:"list"`
	}
	if !decode(w, r, &req) {
		return
	}

	a.updateTask(w, r, func(t *domain.Task) error {
		return t.Move(req.List, a.now())
	})
}

// reopenTask reopens a done task or restores a dropped one.
func (a *api) reopenTask(w http.ResponseWriter, r *http.Request) {
	a.updateTask(w, r, func(t *domain.Task) error {
		t.Reopen(a.now())
		return nil
	})
}

// revertTask puts a task back from one state to another, for undo and redo.
func (a *api) revertTask(w http.ResponseWriter, r *http.Request) {
	var req struct {
		From domain.State `json:"from"`
		To   domain.State `json:"to"`
	}
	if !decode(w, r, &req) {
		return
	}

	a.updateTask(w, r, func(t *domain.Task) error {
		return t.Revert(req.From, req.To)
	})
}

// updateTask loads the task named in the path, applies change and saves it.
func (a *api) updateTask(w http.ResponseWriter, r *http.Request, change func(*domain.Task) error) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeError(w, store.ErrNotFound)
		return
	}
	task, err := a.store.GetTask(r.Context(), id)
	if err != nil {
		writeError(w, err)
		return
	}
	if err := change(&task); err != nil {
		writeError(w, err)
		return
	}
	if err := a.store.UpdateTask(r.Context(), task); err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, a.response(task, a.today()))
}

func decode(w http.ResponseWriter, r *http.Request, v any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxBodyBytes)
	if err := json.NewDecoder(r.Body).Decode(v); err != nil {
		if errors.Is(err, domain.ErrInvalidDate) {
			writeError(w, err)
			return false
		}
		writeJSON(w, http.StatusBadRequest, errorBody{"invalid JSON body"})
		return false
	}
	return true
}

type errorBody struct {
	Error string `json:"error"`
}

// writeError maps domain and store errors to HTTP responses.
func writeError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, domain.ErrTitleRequired), errors.Is(err, domain.ErrInvalidList),
		errors.Is(err, domain.ErrInvalidState):
		writeJSON(w, http.StatusBadRequest, errorBody{err.Error()})
	case errors.Is(err, domain.ErrInvalidDate):
		// JSON decoding wraps this one in details that mean nothing to a user.
		writeJSON(w, http.StatusBadRequest, errorBody{domain.ErrInvalidDate.Error()})
	case errors.Is(err, domain.ErrChanged):
		writeJSON(w, http.StatusConflict, errorBody{err.Error()})
	case errors.Is(err, store.ErrNotFound):
		writeJSON(w, http.StatusNotFound, errorBody{err.Error()})
	default:
		slog.Error("request failed", "err", err)
		writeJSON(w, http.StatusInternalServerError, errorBody{"internal error"})
	}
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(v); err != nil {
		slog.Error("encoding response", "err", err)
	}
}
