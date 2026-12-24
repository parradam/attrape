# Architecture

Attrape is a single-user task manager. A Go server stores tasks in SQLite and serves a React app that's built into the binary.

## Layout

```
cmd/server/          main: reads config from env, opens the store, starts HTTP
internal/domain/     business rules, with table-driven tests
  task.go            Task, List, State, NewTask, Edit, Complete, Drop, Reopen, Move, Revert
  date.go            Date (a plain day), DateOf, ParseTimezone
  dates.go           what a task's dates mean on a given day (DatesOn), and the Today and Upcoming views
internal/store/      SQLite access: Open runs migrations; task queries; view filters and ordering
  migrations/        numbered .sql files, embedded and applied at startup
internal/httpapi/    HTTP handlers: decode a request, call domain and store, encode JSON; serves the web app
web/                 React app (see Frontend below)
  embed.go           embeds web/dist into the Go binary
specs/               specs and plans for each piece of work
justfile             dev, test, lint, fmt and build commands
.golangci.yml        Go lint and format config (web lint config is in web/eslint.config.js, web/.prettierrc.json)
```

## Frontend

```
web/src/
  main.tsx           mounts the app
  App.tsx            picks the view from the URL; lays out the sidebar and the view; owns the undo
                     history and whether the shortcut overlay is open
  index.css          Tailwind import and @theme tokens (colours, radii, shadows, font)
  api/
    client.ts        request(), ApiError, errorMessage(): the only code that calls fetch
    tasks.ts         Task, TaskDates, ViewData, List, ViewName and TaskState types, stateOf, and
                     tasksApi (view, create, edit, complete, drop, reopen, move, revert)
  components/        shared presentational pieces: Checkbox, AddButton, Toast (with an optional
                     action button, such as Undo), icons
  hooks/             shared behaviour: useShortcuts (keyboard, including two-key sequences such as
                     "g n"), useSwipe (touch), useRoute (URL)
  features/
    tasks/           task UI any view can reuse: TaskRow (and its inline editor with the mobile
                     buttons), DateField (a date picker in the editor), DateNotes (the dates on
                     a row), dates.ts (wording for dates and day headings), QuickCapture
    views/           views.ts (every view: title, path, key, icon, list), ViewPage (loads a view,
                     owns selection, editing, capture, day headings, the keys and the toast),
                     Sidebar, ViewMenu (mobile), ViewLink
    undo/            useUndoHistory (the steps that can be undone and redone in this tab) and
                     describe.ts (the toast wording for a change, an undo and a redo)
    shortcuts/       ShortcutsOverlay: every keyboard shortcut, with the go-to and move keys
                     built from views.ts
  test/
    setup.ts         Vitest setup: stubs DOM methods jsdom lacks (e.g. scrollIntoView)
    task.ts          task(), dates() and viewData(): build API data for tests
```

Rules for where code goes:
- `api/` is the only place that knows URLs and JSON shapes. Each resource gets its own file next to `tasks.ts`.
- `components/` don't call the API or know about features. They take props and render.
- `hooks/` hold behaviour shared by more than one feature.
- `features/<name>/` holds one area of the app. `ViewPage` owns a view's state and passes callbacks down. Task UI shared between views lives in `features/tasks/`. Every view so far is one `ViewPage` driven by `views.ts`; a view that works differently, such as a project, gets its own folder and reuses `features/tasks/`.
- Task changes wait for the server and show the task it returns. The UI picks which control to show from `status`, but whether a change does anything is decided on the server.
- Every move or status change goes through `ViewPage`'s `change`, which records it in the undo history. Undo and redo call `tasksApi.revert`, and `ViewPage`'s `place` shows the returned task the same way for a change, an undo or a redo: an open task that no longer belongs leaves the view, one that now belongs reloads the view and is selected, and a status change stays in place, under the same day heading, until reload.
- Saving a new date on an open task reloads the view, so the server decides where it goes. Coming back to the tab reloads it only if the server's day has changed, and never under an open editor.
- The UI doesn't work out what dates mean. It words `task.dates` from the server, and formats days as plain text so the browser's timezone doesn't matter.
- Imports point one way: features use api, components and hooks, but never the reverse.
- Tests sit next to the code (`*.test.tsx`) and mock `tasksApi`, not `fetch`.
- Styling uses Tailwind classes with the theme tokens (`bg-accent`, `rounded-row`, `shadow-card`), not raw colours.

## Request flow

1. `httpapi` matches the route, decodes JSON, and loads the task from `store` if it needs one.
2. A `domain` function or method applies the change and enforces the rules. It returns `domain.ErrTitleRequired` and similar errors.
3. `store` saves the result. `writeError` maps domain and store errors to status codes: 400 for rule errors, 409 for `domain.ErrChanged`, 404 for `store.ErrNotFound`, 500 for anything else.
4. `httpapi` adds what the task's dates mean today (`DatesOn`), using the server's clock and `TZ`.
5. The UI shows the task the server returns, or its error message. It doesn't repeat the rules.

Paths outside `/api/` and `/healthz` serve the web app. Unknown paths get `index.html`, and the client's `useRoute` picks the view: `/inbox`, `/today`, `/upcoming`, `/next`, `/waiting`, `/someday`, `/completed` or `/dropped`. Anything else goes to `/inbox`.

## API

| Method and path | Body | Returns |
|---|---|---|
| `GET /api/views/{view}` | | `{today, tasks}` for `inbox`, `today`, `upcoming`, `next`, `waiting`, `someday`, `completed` or `dropped`; 404 for any other name. `today` is the server's day |
| `POST /api/tasks` | `{title, description?}` | 201 Task, in the Inbox |
| `PATCH /api/tasks/{id}` | `{title?, description?, do_at?, due_at?}` | Task. Dates are `YYYY-MM-DD`; null clears one, and anything else is a 400 |
| `POST /api/tasks/{id}/complete` | | Task |
| `POST /api/tasks/{id}/drop` | | Task |
| `POST /api/tasks/{id}/reopen` | | Task; also restores a dropped task |
| `POST /api/tasks/{id}/move` | `{list}` | Task, or 400 for an unknown list |
| `POST /api/tasks/{id}/revert` | `{from, to}`, each `{status, list, completed_at, dropped_at, updated_at}` | Task; 409 if the task is no longer in `from`, 400 for an impossible `to` |
| `GET /healthz` | | 200 |

Every Task includes `dates`: `do_arrived`, `due_in_days`, `due_warning`, `in_today`, `upcoming_on` and `closed_on`.

## Data

One table, `tasks`, created by `001_tasks.sql`; `002_task_list.sql` adds `list` and `003_dropped_at.sql` adds `dropped_at`. A task's `list` says where it belongs and its `status` whether it's open, done or dropped. Open tasks appear in their list's view, and also in Today or Upcoming if their dates put them there, except Someday tasks. Done ones appear in Completed and dropped ones in Dropped. Done and dropped tasks keep their list, so reopening returns them to it.

The store has one query per kind of view: `ListOpen(list, today)` uses the shared `taskOrder`, and `ListCompleted` and `ListDropped` show the newest first. `ListDated` returns every open task with a date, for `domain.Today` and `domain.Upcoming` to pick and sort.

Timestamps are UTC text at fixed width. `do_at` and `due_at` are plain days (`YYYY-MM-DD`). `project_id` and `area_id` exist but aren't used until later specs.

## Running

- `just dev`: Vite on :5173, proxying `/api` to Go on :8080. The database is `./data/attrape.db`.
- `just lan`: the same, but other devices on the local network can use it, at the Network address Vite prints. There's no login, so only use it on a network you trust.
- `just test`: Go tests, then Vitest.
- `just lint`: golangci-lint for Go, then `tsc`, ESLint (including Tailwind class checks) and Prettier for `web/`.
- `just fmt`: applies golangci-lint's formatters, ESLint fixes and Prettier.
- `just build`: builds the web app, then `bin/attrape` with the app embedded.
- `docker compose up`: distroless image. Data is in the `data` volume at `/data`, and the server listens on `127.0.0.1:8080` unless `BIND_ADDR` is set.
- `TZ`, such as `Europe/London`, decides when a day starts and ends, however the app is run. Unset means UTC.
