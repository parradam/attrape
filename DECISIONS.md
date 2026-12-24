# Decisions

Choices that would be expensive to reverse. Never rewrite an entry; add a new one that supersedes it.

## 2026-10-24: One Go binary with the React app embedded
**Decision:** A Go server serves the JSON API and the built React app, which is embedded with `go:embed` (`web/embed.go`). Deployed as a single Docker container.
**Why:** One thing to build, deploy and back up. No separate web server or CORS.
**Alternatives:** Separate frontend hosting, which adds a second deployment for no gain at this size.

## 2026-10-24: Standard library HTTP routing
**Decision:** Routes use `net/http.ServeMux` method and path patterns. No router dependency.
**Why:** The standard library covers what we need.

## 2026-10-24: SQLite via `modernc.org/sqlite`
**Decision:** Data lives in one SQLite file, opened with the pure-Go `modernc.org/sqlite` driver. A single connection with WAL mode.
**Why:** No cgo, so the build is static and the Docker image can be distroless. Speed is not a concern for one user.
**Alternatives:** `mattn/go-sqlite3` is faster but needs cgo and a C toolchain in the build.

## 2026-10-24: Migrations without a library
**Decision:** Migrations are numbered `.sql` files in `internal/store/migrations`, embedded and applied in order at startup. `PRAGMA user_version` records how many have run. Migrations are only ever added, never edited.
**Why:** A few dozen lines; no dependency needed.

## 2026-10-24: Integer IDs
**Decision:** Tables use SQLite `INTEGER PRIMARY KEY` IDs.
**Why:** Simple, and the server is always online and creates every row.
**Revisit if:** clients ever need to create rows offline.

## 2026-10-24: How dates and times work
**Decision:** Timestamps are stored in UTC as fixed-width text (`2006-01-02T15:04:05.000000Z`) so they sort correctly as strings. "Today" and displayed dates use the user's timezone. How the server learns that timezone, probably a single `TZ` setting, is decided in 001b, the first spec that uses dates.

## 2026-10-24: No login, VPN only
**Decision:** There's no authentication. The app runs on a VPS that is reachable only over a VPN. `docker-compose.yml` binds to `127.0.0.1` unless `BIND_ADDR` is set.
**Why:** Single user. The VPN is the access control.
**Revisit if:** the app is ever exposed beyond the VPN.

## 2026-10-24: Business rules live on the server
**Decision:** Rules such as "a task needs a title" live in `internal/domain`. The UI doesn't re-check them; it sends the request and shows the server's error message.
**Why:** One place to change a rule.

## 2026-10-24: Task list filters and ordering live in SQL
**Decision:** Each view's filter, such as the Inbox, is a store query. Every list uses the shared `taskOrder` in `internal/store/tasks.go`: soonest `do_at` first, then undated tasks oldest first.
**Why:** Filtering in Go would mean loading every task. Each query has its own test.

## 2026-10-24: React, Vite, TypeScript and Tailwind
**Decision:** The UI uses React with TypeScript, built with Vite, and styled with Tailwind v4 utility classes. Shared colours, radii and shadows are `@theme` tokens in `web/src/index.css`. Components use the tokens, not raw values. Tests use Vitest and Testing Library on jsdom. There's no component library, router, data-fetching library or gesture library.
**Why:** A small, common stack. Tokens keep later views consistent.

## 2026-10-24: Visual style similar to Things 3
**Decision:** A calm, spacious layout with round checkboxes and one blue accent, using the system font. Only the layout and feel are borrowed. The icons and colours are our own, and nothing is copied from the app. Light theme only for now; dark mode can come later through the same tokens.

## 2026-10-24: `just` as the command runner
**Decision:** `dev`, `test` and `build` are recipes in a `justfile`. Contributors need `just` installed.
**Why:** Simpler syntax than make for a command runner, with no file-target rules.
**Alternatives:** make.

## 2026-10-24: Frontend folders by role, then by feature
**Decision:** `web/src` is split into `api/`, `components/`, `hooks/` and `features/<name>/`. Imports point one way: features use the other three, never the reverse. See ARCHITECTURE.md for the rules.
**Why:** New views, such as Today and projects, slot in as feature folders and reuse the shared pieces.

## 2026-10-24: Linting and formatting
**Decision:** `just lint` checks everything and `just fmt` fixes what it can.
- **Go:** golangci-lint v2 (`.golangci.yml`) with the standard linters (errcheck, govet, ineffassign, staticcheck, unused) and the gofmt/goimports formatters. staticcheck's SA1019 covers deprecated APIs. It's installed as a binary, like `just`, not added to `go.mod`.
- **Web:** ESLint with typescript-eslint's `strictTypeChecked` preset, react-hooks and eslint-plugin-better-tailwindcss.
  - The strict preset is needed for `no-deprecated`: `tsc` never reports deprecated APIs as errors, and the recommended preset leaves the rule out. Two of its rules are relaxed for common React patterns: `no-confusing-void-expression` allows arrow shorthand (`onClick={() => setOpen(true)}`), and `restrict-template-expressions` allows numbers (`/api/tasks/${id}`).
  - The Tailwind plugin catches non-canonical classes such as `size-[18px]` → `size-4.5`, plus unknown, duplicate and conflicting classes. `rootFontSize: 16` matches the VS Code Tailwind extension.
- **Formatting:** Prettier with prettier-plugin-tailwindcss formats TS, CSS, JSON and HTML in `web/`, and owns Tailwind class order. The overlapping ESLint order and line-wrapping rules are off.

**Why:** Catch in the terminal what the editor shows, for every language in the repo.
**Alternatives:** Biome is one tool, but it can't check canonical Tailwind classes.

## 2026-10-24: TypeScript pinned to 6.0
**Decision:** `typescript` is pinned to `~6.0.3`, down from 7.0.2.
**Why:** typescript-eslint supports only TypeScript below 6.1, with no release for 7 yet. The language is the same; 7 is mainly a faster compiler.
**Revisit when:** typescript-eslint supports TypeScript 7.

## 2026-11-22: A task's list is separate from its status
**Decision:** Each task has a `list` (`inbox`, `next`, `waiting` or `someday`, enforced by a CHECK) as well as its `status`. Open tasks appear in their list's view; Completed and Dropped come from `status`, so they aren't lists. Done and dropped tasks are frozen: completing, dropping and moving them does nothing until they're reopened, which returns them to the list they kept. The rules are `Complete`, `Drop`, `Reopen` and `Move` in `internal/domain`.
**Why:** A task can't be in two places, and reopening needs to know where it came from. Freezing done and dropped tasks means there's only one way back, so no combination of status and list needs special handling.
**Alternatives:** One column for both, with `completed` and `dropped` as places. Reopening would then lose the task's list.

## 2026-11-22: Completed and Dropped show the newest first
**Decision:** Supersedes the ordering part of "Task list filters and ordering live in SQL". The four views of open tasks still use the shared `taskOrder`. Completed is ordered by `completed_at` and Dropped by `updated_at`, both newest first, with `id` as the tie-break.
**Why:** In these views you're looking for something you just finished or binned. Dropped has no `dropped_at`, so editing a dropped task moves it to the top; that's acceptable.
**Revisit if:** Dropped needs a stable order, which would mean adding `dropped_at`.

## 2026-11-22: Client-side routing without a library
**Decision:** Each view has a path (`/inbox`, `/next` and so on). `useRoute` in `web/src/hooks` wraps `history.pushState` and `popstate`, and `App` maps the path to a view using the table in `features/views/views.ts`. `/` and unknown paths go to `/inbox`. The server already serves `index.html` for any path that isn't a file.
**Why:** Six flat paths need about 30 lines, not a dependency.
**Revisit if:** nested routes arrive, for example with projects in 001e.

## 2026-11-22: Task changes wait for the server
**Decision:** Completing, dropping, reopening and moving a task send the request and then show the task the server returns. 001a updated the row before the server replied. A moved task leaves the view when its returned list no longer matches the view's. While a change is in flight, further changes to that task are ignored.
**Why:** Whether a change does anything depends on the task's status, and that rule lives in the domain. Guessing in the UI would copy it there. On a VPN the delay isn't noticeable.
**Alternatives:** Optimistic updates with the rules copied to the UI.

## 2026-11-22: The timezone setting moves to 001d
**Decision:** Updates "How dates and times work", which said the timezone would be decided in 001b. 001b shows no dates, so `TZ` is decided in 001d, with Today and Upcoming.

## 2026-12-03: How features are specified, planned and tested
**Decision:** A spec is a goal plus numbered examples of what I'll see, with no technical detail. A plan opens with the decisions I need to make and a plain-English test table covering every example. A fresh subagent reviews the plan before I approve those two sections. Each step's tests are written and seen to fail first, kept in a `WIP:` commit, then folded into one commit with the code, so every commit in a PR passes. UI steps are also checked by running the app. Fixes and tweaks skip the spec and plan. Done specs are history; the code, this file and ARCHITECTURE.md are current.
**Why:** In 001a and 001b, behaviour was decided in the plan's assumptions, tests were described only in prose, and nothing showed what was planned compared with what was built. Approving plain-English tests is a check I can make; proving the order of commits isn't.
**Alternatives:** Red and green commits in the history (I want every commit to pass). A hook such as tdd-guard that blocks code until a test fails, or mutation testing to check test quality; both add tools, so they're left until after 001c.

## 2026-12-20: Undo and redo use one exact revert, checked by the server
**Decision:** `POST /api/tasks/{id}/revert {from, to}` puts a task back from one state (status, list, completed time, updated time) to another, using `(*Task).Revert` in `internal/domain`. Undo reverts a change from its after state to its before state; redo goes the other way. The server refuses with 409 if the task's status, list or completed time no longer match `from`, and with 400 if `to` isn't a state a task can be in. A task edited since keeps the time of its edit.
**Why:** Sending the opposite action isn't exact: completing again gives a new completed time and dropping again a new updated time, so an undone reopen or restore would jump to the top of Completed or Dropped. One action for every case also means the browser doesn't need to know which action undoes which.
**Alternatives:** Opposite actions (`reopen` for `complete` and so on), which are simpler but not exact. A history table on the server, which would let history survive a reload, but 001c doesn't need it.

## 2026-12-20: Undo history lives only in the browser tab
**Decision:** `useUndoHistory` in `features/undo` keeps the undo and redo steps in memory. `App` owns it, so it lasts across view changes but not a reload. Each step holds the task's id, its before and after states, and the toast wording.
**Why:** The spec wants history gone after a reload, and a single user doesn't need it shared between devices.
**Revisit if:** history should survive a reload or follow you between devices.

## 2026-12-24: Do and Due dates are plain days
**Decision:** `do_at` and `due_at` hold a day as `YYYY-MM-DD` text, with no time or timezone. In Go they're `domain.Date`, which compares and sorts as text. Completed, dropped, created and updated times are still UTC timestamps, as in "How dates and times work".
**Why:** "Do this on Friday" means the same day whatever the timezone. Storing it as a timestamp would shift dates when `TZ` or the clocks change.
**Revisit if:** tasks ever need a time of day.

## 2026-12-24: The `TZ` setting decides what today is
**Decision:** Completes "How dates and times work" and "The timezone setting moves to 001d". The server reads `TZ` (an IANA name such as `Europe/London`) at startup. Unset means UTC, and an unknown name stops the server. Go's timezone data is embedded with `time/tzdata`. The browser's timezone is never used: the server sends today's date with each view, and the UI formats days as plain text.
**Why:** One user in one place, so one setting. Go silently falls back to UTC for a bad `TZ`, which would put tasks on the wrong day with no sign of why. The distroless image can't be relied on for timezone data.

## 2026-12-24: What a task's dates mean is worked out in the domain
**Decision:** Supersedes "Task list filters and ordering live in SQL" for Today and Upcoming only. The store returns the open tasks that have a date, and `domain.Today` and `domain.Upcoming` pick and sort them. `(Task).DatesOn` works out whether a Do date has arrived, the days until Due, whether the warning is on, and which views the task is in. The API sends these with every task as `dates`, and the UI only words them. The warning starts `DueWarningDays` (3) before the Due date.
**Why:** The UI needs the same answers as the filters, to know whether a changed task still belongs in the view. In SQL the rules would exist twice. Few tasks have dates, so loading them all is cheap.

## 2026-12-24: A list shows arrived tasks first and future ones last
**Decision:** Supersedes the ordering in "Task list filters and ordering live in SQL" for Inbox, Next Actions, Waiting and Someday. Tasks whose Do date has arrived come first, then those with no Do date, then those with a future one, soonest first. Ties are oldest first.
**Why:** Tasks with a future Do date stay in their list, but putting them above tasks that can be done now would get in the way.
**Revisit when:** Next Actions is grouped by project, in 001e.

## 2026-12-24: Dropped tasks record when they were dropped
**Decision:** Supersedes the ordering of Dropped in "Completed and Dropped show the newest first". Tasks have a `dropped_at`, set and cleared like `completed_at`, and Dropped is ordered by it. It's part of the state that undo and redo restore, extending "Undo and redo use one exact revert, checked by the server". Tasks dropped before this got their `updated_at`.
**Why:** Dropped now has day headings, and ordering by `updated_at` would put an old task under "Today" after an edit.
