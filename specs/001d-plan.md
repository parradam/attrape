# 001d — Plan

**Spec:** 001d-spec.md
**Status:** Draft

## 1. Decisions for you
- D1. How dates are stored. **Recommend:** Do and Due are stored as plain days, such as `2027-03-05`, in the existing `do_at` and `due_at` columns. A day has no timezone, so changing `TZ` later never shifts a date you set. No new dependency.
- D2. Where the date rules live. **Recommend:** the server decides what counts as today, which tasks are in Today and Upcoming, and when a warning starts. It sends the answers with each task, and the browser only words and displays them. For Today and Upcoming, the server loads the open tasks that have a date and applies the rules in Go. This departs from the earlier decision to filter in SQL, but keeps the rules in one place.
- D3. When a task was dropped. **Recommend:** a new `dropped_at` column, filled in from the last updated time for tasks already dropped (E21). Undo and redo restore it exactly, as they do the completed time.
- D4. What saving a new date does to the rest of the view. **Recommend:** the view reloads, so the task lands in the right place (E18). Tasks you've just completed or dropped in that view leave at that point, instead of waiting for you to reload. Nothing reloads if you save only a title or notes, if the task you're editing is done or dropped, or if you're in Completed or Dropped, where dates don't affect the order.
- D5. Where dates go on a row. **Recommend:** on a small second line under the title, Do first, then Due with its flag. The title keeps its full width on a phone. A task with no dates keeps its single line.
- D6. Colours. **Recommend:** a Do date is grey, and its "Today" note is blue. A Due date is grey, turns amber from 3 days before, and red once overdue. On a done or dropped task it's grey, with "Due" but no flag.
- D7. Clearing a date. **Recommend:** a small × beside each date that's set, because not every browser's picker has a clear button.
- D8. A half-typed date, such as a day with no year. **Recommend:** it's ignored on save and the task keeps the date it had.
- D9. Ties. **Recommend:** tasks with the same date are listed oldest first, as undated tasks are now.
- D10. Coming back after midnight while a task is open for editing. **Recommend:** the view waits until you close the editor, so nothing you've typed is lost. Coming back on the same day changes nothing, so tasks you've just completed stay where they are.
- D11. A task reopened in Completed, or restored in Dropped. **Recommend:** it stays under the same day heading until reload, as it already stays in place.
- D12. `TZ` when running locally. **Recommend:** `just dev` and Docker both read `TZ` from your environment, and use UTC if it isn't set.
- D13. Where a task captured in the Inbox appears. **Recommend:** straight in its E17 place, after the other undated tasks and above any with a future Do date, and selected. At the moment it always goes to the bottom.
- D14. Clicking another task while an editor is open. **Recommend:** the edit saves and the task you clicked stays selected. E18's "keeps it selected" applies when you haven't selected something else.
- D15. Spacing in the sidebar and mobile menu. **Recommend:** Inbox, Today, Upcoming and the other lists sit together, with one gap before Completed, as now.

## 2. Test cases
Unless a test says otherwise, today is Monday 1 March 2027 and the timezone is UTC.

| ID | Covers | Given → when → then | Level |
|----|--------|---------------------|-------|
| T1 | E2 | Table: a real day is accepted; a day with a time, an impossible day such as 30 February, and other text are refused | domain |
| T2 | E2 | Table: edit an open, done or dropped task to set, change or clear each date, including a past date and Do after Due → the dates are saved, and the status and list are unchanged | domain |
| T3 | E3 | A task with both dates → complete, drop, reopen, restore, move, then undo and redo each → both dates are unchanged | domain |
| T4 | E4, E5, E6 | Table: Do yesterday, today and tomorrow, and Due from 4 days ahead to 2 days ago → whether Do has arrived, the days until Due, and whether the warning is on; the warning starts at exactly 3 days | domain |
| T5 | E11 | Table: rows R1 to R12, using both edges of each range, for a task in each of Inbox, Next Actions and Waiting → in Today or not, and in Upcoming or not and under which day | domain |
| T6 | E11 | A Someday task, a done task and a dropped task, each with Do today and Due tomorrow → in neither Today nor Upcoming | domain |
| T7 | E13, D9 | Tasks with and without a warning, some sharing a date → Today lists warnings first by soonest Due, then the rest by earliest Do; ties are oldest first | domain |
| T8 | E14, D9 | Tasks with one or two future dates, some sharing a day and one a year ahead → Upcoming lists each once, by its earlier future date; ties are oldest first | domain |
| T9 | E20, E22, D3 | Drop a task → the dropped time is set; restore it → cleared; undo the restore → the original dropped time is back exactly; undo is refused if the dropped time has changed, or if a dropped state has no dropped time | domain |
| T10 | E23 | With Europe/London, a task completed at 00:30 on 1 July, and one dropped then → their day is 1 July; with UTC it's 30 June | domain |
| T11 | E23 | With Europe/London, at 23:30 UTC on 30 June → today is 1 July; days until Due are right across both clock changes | domain |
| T12 | E24 | Table: no timezone gives UTC; Europe/London is accepted; "Europe/Londn" is refused with an error containing that value | domain |
| T13 | E1, D1 | Save a task with both dates, one or neither → reading it back gives the same days | store |
| T14 | E17, D9 | In each of the four lists: tasks with Do yesterday, today, none, tomorrow and next week → listed in that order; undated ties are oldest first; the next day, tomorrow's task has moved above the undated one | store |
| T15 | E20 | Drop two tasks, then edit the older one → Dropped keeps the latest dropped first | store |
| T16 | E21 | A database from before this spec with a dropped task → after upgrading, its dropped time is its last updated time; open and done tasks have none | store |
| T17 | E1, E2 | Through the API: set both dates; edit only the title → dates are kept; clear one date → the other is kept; send an invalid date → 400 and nothing changes | HTTP |
| T18 | E11, E12 | Through the API: a Next Actions task due in 2 days → it's in Today, Upcoming and Next Actions; move it to Someday → it's only in Someday | HTTP |
| T19 | E19, E20, E22 | Through the API: complete and drop tasks on different days → Completed and Dropped give each one's day, newest first; restore a dropped task and undo it → same day and position as before | HTTP |
| T20 | E23, E25 | Through the API, with Europe/London, just before and just after midnight there → the view reports the new day, and a task with Do on that day is in Today | HTTP |
| T21 | E1 | Open a task, set Do and Due, and save with Enter → both are sent with the title and notes; the fields show the saved dates when reopened | UI |
| T22 | E1, D7 | A task with a Do date → press × beside it and save → Do is cleared and Due is kept; a date that isn't set has no × | UI |
| T23 | D8 | A date field that the browser reports as incomplete → save → that date isn't changed | UI |
| T24 | E4, E5, E6, E8, E23 | Table: each date note's exact wording, from "Fri 5 Mar" and "Due Tue 9 Mar" through "Due in 3 days" to "2 days overdue", with "1 day overdue" in the singular, and the year on dates in another year; the same with the browser in Honolulu and in Auckland | UI |
| T25 | E4, E5, E6, E11, D6 | In Next Actions and in Someday, tasks with a future Do, an arrived Do, a distant Due, a warning and an overdue Due → each shows its note, with a flag on Due notes only; distant, warning and overdue each have their own colour | UI |
| T26 | E4 | In Today, tasks due tomorrow with Do today and with Do on Friday → both show "Due tomorrow" and no Do note; in Upcoming, the second also shows "Fri 5 Mar" | UI |
| T27 | E7, D6 | Done and dropped tasks with a Do date and an overdue Due date → show "Due Fri 26 Feb" muted, with no flag, countdown or Do date | UI |
| T28 | E9, D15 | The sidebar and the mobile menu list Inbox, Today, Upcoming, Next Actions, Waiting, Someday, Completed, Dropped, with a gap only before Completed; opening the Today or Upcoming URL directly shows that view | UI |
| T29 | E10 | `g t` and `g u` go to Today and Upcoming; with a task selected, `t` alone sends nothing and `u` alone undoes; the overlay lists both go-to keys, and no move key for either | UI |
| T30 | E12 | Rows in Today and Upcoming show the task's list name | UI |
| T31 | E14, E23 | Upcoming with tasks tomorrow, on 3 March and in January 2028 → headings "Tomorrow", "Wed 3 Mar" and "Wed 5 Jan 2028", each with its tasks and no empty days, wherever the browser is; `j` moves across headings | UI |
| T32 | E15 | Empty Today and Upcoming → their exact messages | UI |
| T33 | E16 | Table: in Today and in Upcoming, complete by key, checkbox and swipe, and drop by key and mobile button → the task stays under the same heading, styled; `u` makes it look open again | UI |
| T34 | E16 | In Today and in Upcoming, press `w` → the task stays and shows "Waiting"; press `s` → it leaves and the next task is selected; `u` → it's back in its place and selected | UI |
| T35 | E16 | In Today, undo a change made in another view to a task that doesn't belong in Today → the view is unchanged | UI |
| T36 | E18, D4 | In Next Actions, save a new Do date → the task moves to its new place and is selected; a task completed there earlier leaves. Saving only a title, a date on a done task, or a date in Completed reloads nothing | UI |
| T37 | E18 | In Today, change the only date to next week; in Upcoming, clear the only date → the task leaves and the next one is selected; if it was last, the one above | UI |
| T38 | E1, E18 | On mobile, change a date and tap "Waiting" in the same editor → the date is saved and the task is moved, including when the new date takes it out of Today | UI |
| T39 | E19, E20, E8, E23 | Completed and Dropped with tasks from today, yesterday, 26 February and last year → headings "Today", "Yesterday", "Fri 26 Feb" and one with a year, wherever the browser is | UI |
| T40 | D11 | Reopen a task in Completed, and restore one in Dropped → it stays under its heading, looking open | UI |
| T41 | E25, D10 | Return to the tab on the same day → nothing changes, including tasks just completed; return on a new day → the view shows the new day | UI |
| T42 | D10 | Return on a new day with an editor open → the typed text is kept; closing the editor saves it and then updates the view | UI |
| T43 | E3, E22, D3 | Undo a drop, and undo a restore → the request includes the exact dropped time on the right side | UI |
| T44 | D13 | Capture a task in an Inbox with undated and future-Do tasks → it appears after the undated ones, above the future ones, and is selected | UI |
| T45 | D14 | Change a date, then click another task → the date is saved, the view reloads and the clicked task is selected | UI |
| M1 | E1, E2, D7, D8 | Run the app at desktop and mobile widths; set, change and clear both dates with the picker; half-type a date and save → the old date is kept | manual |
| M2 | E4–E8, D5, D6 | Look at rows with every kind of note at both widths → distant is grey, warning amber and overdue red, each with at least 4.5:1 contrast; a long title is cut off without hiding the dates | manual |
| M3 | E3, E9–E16, D15 | Go to Today and Upcoming by key, sidebar and mobile menu, and reload each. Check the empty messages, order, headings and list names, and that a dated Someday task is in neither. In both views, complete, drop, move, undo and redo a task with both dates, by key and with the mobile buttons → it behaves as E16 says and keeps its dates | manual |
| M4 | E17, E18, D13, D14 | In Next Actions, give a task a future Do date, then today's → it goes to the bottom, then the top. In Today and Upcoming, change a date so the task no longer belongs → it leaves. Capture a task in an Inbox that has a future-Do task → it appears above it | manual |
| M5 | E19–E23 | Check the headings in Completed and Dropped using a copy of a database from before this spec; edit an old dropped task and undo a restore; view with the browser in a timezone where it's a different day → the headings don't change | manual |
| M6 | E23, E24, D12 | Start the built app and the Docker container with `TZ` unset, set to Europe/London, and set to a bad value → the first two run; the last stops and names the value | manual |
| M7 | E25 | Run the server with `TZ` set to Pacific/Pago_Pago and leave the tab open; restart it with Pacific/Kiritimati, 25 hours ahead, and come back to the tab → the view shows the new day | manual |

## 3. Steps
1. **Date and timezone rules, and saving dates:** T1, T2, T4, T11, T12, T13
2. **Dropped time, from the database to undo:** T3, T9, T10, T15, T16, T43
3. **Today and Upcoming rules:** T5, T6, T7, T8
4. **API, `TZ` setting and order in lists:** T14, T17, T18, T19, T20, M6
5. **Dates in the editor and on rows:** T21, T22, T23, T24, T25, T27, M1, M2
6. **Today and Upcoming views:** T26, T28, T29, T30, T31, T32, T33, T34, T35, M3
7. **Moving after a date change, and capture:** T36, T37, T38, T44, T45, M4
8. **Headings in Completed and Dropped:** T39, T40, M5
9. **New day:** T41, T42, M7
10. **Docs:** DECISIONS.md and ARCHITECTURE.md

## 4. Technical notes
- **Data:** `003_dropped_at.sql` adds `dropped_at TEXT` and sets it to `updated_at` where the status is `dropped`. `do_at` and `due_at` are always null so far, so they need no conversion.
- **Keeping each commit working:** step 1 updates the store and handlers for the new date type. Step 2 includes the migration and adds `dropped_at` to the browser's `TaskState` and `stateOf`, because the server refuses an undo without it. Step 4 changes the shape of the view response, so it also updates `tasksApi.view` and how `ViewPage` loads.
- **Interfaces:**
  - Domain:
    - `Date`, a calendar day that encodes as `YYYY-MM-DD`, with `ParseDate` and `DateOf(time, location)`. `Task.DoAt` and `Task.DueAt` become `*Date`.
    - `ParseTimezone(name)`, which returns UTC for an empty name. `time/tzdata` is embedded, so the container doesn't depend on its image for timezones.
    - `Edit` also takes the two dates. `State` and `Revert` gain `dropped_at`.
    - `DueWarningDays = 3`. `(Task).DatesOn(today, location)` returns `do_arrived`, `due_in_days`, `due_warning`, `in_today`, `upcoming_on` and `closed_on`. `Today(tasks, today)` and `Upcoming(tasks, today)` filter and sort using the same rules.
  - Store: `ListOpen(list, today)`, `ListDated()` (open tasks with either date), and `ListDropped` ordered by `dropped_at`.
  - HTTP:
    - `New` also takes the location and a clock, so tests can set the time.
    - Every returned task includes `dates`, the result of `DatesOn`.
    - `GET /api/views/{view}` returns `{today, tasks}` instead of a list, and accepts `today` and `upcoming`.
    - `PATCH /api/tasks/{id}` accepts `do_at` and `due_at`: absent keeps the date, null clears it. An invalid date is a 400.
  - Frontend:
    - `features/tasks/dates.ts` words the notes and headings from `today` and `dates`. It formats plain days without converting them through the browser's timezone.
    - `ViewPage` records each task's heading when the view loads, so a status change doesn't move it (D11). `place` uses `dates.in_today` and `dates.upcoming_on` to tell whether a task belongs.
    - After saving a date, `ViewPage` waits for the reload before a mobile button's action runs, and that action uses the task the save returned, which may no longer be in the view (T38).
    - On `visibilitychange` and `focus`, `ViewPage` fetches the view and uses it only if `today` has changed.
- **Files:**
  - Go: `internal/domain/` (`task.go`, new `date.go` and `dates.go`), `internal/store/tasks.go`, the new migration, `internal/httpapi/handlers.go`, `cmd/server/main.go`, and their tests.
  - Web: `api/tasks.ts`, `components/icons.tsx`, `features/tasks/TaskRow.tsx`, `features/tasks/dates.ts` (new), `features/views/views.ts`, `features/views/ViewLink.tsx` (spacing), `features/views/ViewPage.tsx`, `index.css` (warning colours), `test/task.ts`, and their tests. The sidebar, mobile menu and overlay contents are built from `views.ts`.
  - `docker-compose.yml`: passes `TZ` through.
  - Docs: DECISIONS.md entries for dates as plain days, `TZ`, Today and Upcoming filtered in Go, the new order in lists, and `dropped_at`. ARCHITECTURE.md for the API, data and where date rules live.

## Changes during the build
None yet.
