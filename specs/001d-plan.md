# 001d — Plan

**Spec:** 001d-spec.md
**Status:** Built

## 1. Decisions for you
- D1. How dates are stored. **Recommend:** Do and Due are stored as plain days, such as `2027-03-05`, in the existing `do_at` and `due_at` columns. A day has no timezone, so changing `TZ` later never shifts a date you set. No new dependency.
- D2. Where the date rules live. **Recommend:** the server decides what counts as today, which tasks are in Today and Upcoming, and when a warning starts. It sends the answers with each task, and the browser only words and displays them. For Today and Upcoming, the server loads the open tasks that have a date and applies the rules in Go. This departs from the earlier decision to filter in SQL, but keeps the rules in one place.
- D3. When a task was dropped. **Recommend:** a new `dropped_at` column, filled in from the last updated time for tasks dropped before this spec. Undo and redo restore it exactly, as they do the completed time.
- D4. What saving a new date does to the rest of the view. **Recommend:** the view reloads, so the task moves to its new place straight away, as the spec asks (E18). Tasks you've just completed or dropped in that view leave at that point, instead of waiting for you to reload. Nothing reloads if you save only a title or notes, if the task you're editing is done or dropped, or if you're in Completed or Dropped, where dates don't affect the order.
- D5. Where dates go on a row. **Recommend:** on a small second line under the title, Do first, then Due with its flag. The title keeps its full width on a phone. A task with no dates keeps its single line.
- D6. Colours. **Recommend:** a Do date is grey, and its "Today" note is blue. A Due date is grey, turns amber from 3 days before, and red once overdue. On a done or dropped task it's grey, with "Due" but no flag.
- D7. Clearing a date. **Recommend:** a small × beside each date that's set, because not every browser's picker has a clear button.
- D8. A half-typed date, such as a day with no year. **Recommend:** it's ignored on save and the task keeps the date it had.
- D9. The order of tasks that share a date. **Recommend:** the task created first is listed first, as tasks with no date are now.
- D10. Coming back after midnight while a task is open for editing. **Recommend:** the view waits until you close the editor, so nothing you've typed is lost. Coming back on the same day changes nothing, so tasks you've just completed stay where they are.
- D11. A task reopened in Completed, or restored in Dropped. **Recommend:** it stays under the same day heading until reload, as it already stays in place.
- D12. `TZ` when running locally. **Recommend:** `just dev` and Docker both read `TZ` from your environment, and use UTC if it isn't set.
- D13. Where a task captured in the Inbox appears. **Recommend:** after the other tasks with no Do date and above any with a future Do date, and selected. That's the order the spec gives for lists (E17). At the moment it always goes to the bottom.
- D14. Clicking another task while an editor is open. **Recommend:** the edit saves and the task you clicked stays selected. The spec says a task stays selected after its date is saved (E18); that applies only if you haven't selected another task.
- D15. Spacing in the sidebar and mobile menu. **Recommend:** Inbox, Today, Upcoming, Next Actions, Waiting and Someday sit together, then a gap, then Completed and Dropped.

## 2. Test cases
How to read the table:
- **Covers** lists what the test checks: E numbers are examples in `specs/001d-spec.md`, and D numbers are decisions in section 1 above.
- **"For each of"** means the same check is repeated for every case listed.
- Unless a test says otherwise, today is Monday 1 March 2027 and the timezone is UTC.

| ID | Covers | Given → when → then | Level |
|----|--------|---------------------|-------|
| T1 | E2 | Read a date sent as text → a real day, such as 2027-03-05, is accepted. For each of a day with a time, an impossible day (30 February), and text that isn't a date → it's refused | domain |
| T2 | E2 | For each of an open, a done and a dropped task: set, change and clear the Do date and the Due date, including a date in the past and a Do date after the Due date → the dates are saved, and the status and list are unchanged | domain |
| T3 | E3 | A task with a Do and a Due date. For each of complete, drop, reopen, restore and move: do it, undo it, then redo it → both dates are unchanged every time | domain |
| T4 | E4, E5, E6 | For each Do date of yesterday, today and tomorrow → it has arrived for yesterday and today, but not tomorrow. For each Due date from 4 days ahead to 2 days ago → the number of days until it's due is right, and the warning is off at 4 days ahead and on from 3 days ahead onwards, including when overdue | domain |
| T5 | E11 | The spec has a table, under "Today and Upcoming", of 12 combinations of Do and Due dates (rows R1 to R12), saying whether a task with those dates is in Today, in Upcoming, or both. For each row, and for a task in each of Inbox, Next Actions and Waiting → the task is where the row says, and under the day it says in Upcoming. Where a row covers several days, test the days next to where the answer changes: yesterday and today for "today or earlier", tomorrow for "future", 1 and 3 days ahead for "1 to 3 days away", 4 days ahead for "more than 3 days away", and today and yesterday for "today or overdue" | domain |
| T6 | E11 | A Someday task, a done task and a dropped task, each with Do today and Due tomorrow → in neither Today nor Upcoming | domain |
| T7 | E13, D9 | Tasks with and without a Due warning, some sharing a date → Today lists those with a warning first, soonest Due date first, then the rest, earliest Do date first. Tasks sharing a date are in the order they were created | domain |
| T8 | E14, D9 | Tasks with one or two future dates, some sharing a day and one a year ahead → Upcoming lists each task once, by the earlier of its future dates, soonest first. Tasks sharing a day are in the order they were created | domain |
| T9 | E20, E22, D3 | Drop a task → its dropped time is recorded. Restore it → the dropped time is cleared. Undo the restore → the original dropped time is back exactly. Undo is refused if the task's dropped time has changed since, or if the undo would leave a dropped task with no dropped time | domain |
| T10 | E23 | A task completed, and another dropped, at 00:30 on 1 July in London, which is 23:30 on 30 June in UTC → with the timezone set to Europe/London, both count as 1 July; with UTC, both count as 30 June | domain |
| T11 | E23 | With the timezone set to Europe/London, at 23:30 UTC on 30 June → today is 1 July. Across the days when UK clocks go forward in March and back in October → the number of days until a Due date is right | domain |
| T12 | E24 | Start with no timezone set → days follow UTC. With Europe/London → it's accepted. With the misspelt "Europe/Londn" → it's refused, and the error contains that value | domain |
| T13 | E1, D1 | For each of a task with both dates, only Do, only Due, and neither: save it and read it back → the dates are the same days | store |
| T14 | E17, D9 | For each of Inbox, Next Actions, Waiting and Someday: a list with tasks whose Do dates are yesterday, today, none, tomorrow and next week → they're listed in that order, and tasks with no Do date are in the order they were created. A day later → the task that was for tomorrow is now above the tasks with no Do date | store |
| T15 | E20 | Drop two tasks, then edit the one dropped first → Dropped still lists the one dropped last at the top | store |
| T16 | E21 | Open a database from before this spec that has an open, a done and a dropped task → the dropped task's dropped time is its last updated time, and the open and done tasks have none | store |
| T17 | E1, E2 | Set both dates → they're saved. Edit only the title → both dates are kept. Clear one date → the other is kept. Send an invalid date → an error (400) and nothing changes | HTTP |
| T18 | E11, E12 | A Next Actions task due in 2 days → it's in Today, Upcoming and Next Actions. Move it to Someday → it's in Someday, and no longer in Today, Upcoming or Next Actions | HTTP |
| T19 | E19, E20, E22 | Complete and drop tasks on different days → Completed and Dropped give the day for each, newest first. Restore a dropped task, then undo that → it's back in Dropped on its original day and in its original position | HTTP |
| T20 | E23, E25 | With the timezone set to Europe/London, load Today just before midnight in London → it reports the old day, and a task whose Do date is the next day isn't in it. Load it just after midnight → it reports the new day, and the task is in it | HTTP |
| T21 | E1 | Open a task, set its Do and Due dates and press Enter → both dates are saved along with the title and notes, and the fields show them when the task is opened again | UI |
| T22 | E1, D7 | A task with a Do date → press × beside it and save → Do is cleared and Due is kept; a date that isn't set has no × | UI |
| T23 | D8 | A date field that the browser reports as incomplete → save → that date isn't changed | UI |
| T24 | E4, E5, E6, E8, E23 | For each note, check its exact wording: "Fri 5 Mar" and "Today" for Do dates; "Due Tue 9 Mar", "Due in 3 days", "Due in 2 days", "Due tomorrow", "Due today", "1 day overdue" and "2 days overdue" for Due dates; and "Wed 5 Jan 2028" for a date in another year. The wording is the same with the browser's timezone set to Honolulu, and to Auckland | UI |
| T25 | E4, E5, E6, E11, D6 | For each of Next Actions and Someday: tasks with a future Do date, a Do date of today, a Due date more than 3 days away, a Due date within 3 days, and an overdue Due date → each shows its note. The Due notes have a flag and the Do notes don't. The three Due notes are grey, amber and red, in that order | UI |
| T26 | E4 | Two tasks due tomorrow, one with a Do date of today and one with a Do date of Friday 5 March. In Today → both show "Due tomorrow" and neither shows its Do date. In Upcoming → the second shows "Due tomorrow" and "Fri 5 Mar" | UI |
| T27 | E7, D6 | For each of a done and a dropped task, with a Do date and a Due date of Friday 26 February → it shows "Due Fri 26 Feb" in grey, with no flag, no "overdue" and no Do date | UI |
| T28 | E9, D15 | The sidebar and the mobile menu each list Inbox, Today, Upcoming, Next Actions, Waiting, Someday, Completed and Dropped, in that order, with a gap only before Completed. Open the web address for Today or for Upcoming directly → that view shows | UI |
| T29 | E10 | Press `g` then `t` → goes to Today. Press `g` then `u` → goes to Upcoming. With a task selected, press `t` alone → nothing happens; press `u` alone → the last change is undone. The shortcut overlay lists Today and Upcoming under "Go to", but not under "Move" | UI |
| T30 | E12 | Rows in Today and Upcoming show the task's list name | UI |
| T31 | E14, E23 | Upcoming with tasks for tomorrow, 3 March 2027 and 5 January 2028 → the headings are "Tomorrow", "Wed 3 Mar" and "Wed 5 Jan 2028", each above its own tasks, with no headings for days without tasks. The headings are the same with the browser's timezone set to Honolulu, and to Auckland. Pressing `j` on the last task of one day selects the first task of the next | UI |
| T32 | E15 | Open Today with no tasks → "Nothing for today." Open Upcoming with no tasks → "Nothing coming up." | UI |
| T33 | E16 | For each of Today and Upcoming: complete a task with `c`, with its checkbox and with a swipe, and drop one with `d` and with the mobile Drop button → the task stays where it is, struck through if completed and greyed out if dropped. Press `u` → it looks open again | UI |
| T34 | E16 | For each of Today and Upcoming, with an Inbox task selected: press `w` → the task stays and shows "Waiting". Press `s` → the task leaves, because Someday tasks aren't shown here, and the next task is selected. Press `u` → the task is back where it was, and selected | UI |
| T35 | E16 | Move a task with no dates from Inbox to Waiting, go to Today, and press `u` → the move is undone and the tasks shown in Today don't change | UI |
| T36 | E18, D4 | In Next Actions, complete one task, then save a new Do date on another → the second task moves to its new place and is selected, and the completed one leaves. For each of these, nothing reloads: saving only a title, saving a date on a done task, and saving a date in Completed | UI |
| T37 | E18 | In Today, change a task's only date to next week → it leaves. In Upcoming, clear a task's only date → it leaves. Each time, the next task down is selected, or the one above if it was the last | UI |
| T38 | E1, E18 | In the mobile editor, change a task's date, then tap "Waiting" before closing it → the date is saved and the task is moved. The same happens in Today when the new date means the task no longer belongs there | UI |
| T39 | E19, E20, E8, E23 | For each of Completed and Dropped, with tasks from 1 March 2027 (today), 28 February 2027, 26 February 2027 and 5 January 2026 → the headings are "Today", "Yesterday", "Fri 26 Feb" and "Mon 5 Jan 2026". They're the same with the browser's timezone set to Honolulu, and to Auckland | UI |
| T40 | D11 | Reopen a task in Completed, and restore one in Dropped → each stays under the same day heading and looks open | UI |
| T41 | E25, D10 | Complete a task, leave the tab and come back on the same day → nothing changes, and the completed task is still shown. Leave and come back on the next day → the view reloads for the new day | UI |
| T42 | D10 | Start editing a task, leave the tab and come back on the next day → the editor stays open with the typed text. Close it → the text is saved, then the view reloads for the new day | UI |
| T43 | E3, E22, D3 | Drop a task and undo it → the undo request says when the task was dropped, and that it should have no dropped time afterwards. Restore a dropped task and undo it → the request says it has no dropped time now, and gives the original one to put back | UI |
| T44 | D13 | An Inbox with tasks with no Do date and tasks with a future Do date. Capture a new task → it appears below the ones with no Do date and above the ones with a future Do date, and is selected | UI |
| T45 | D14 | Open a task, change its date, then click a different task → the date is saved, the view reloads, and the task that was clicked is selected | UI |
| M1 | E1, E2, D7, D8 | At desktop and mobile widths, set, change and clear a Do date and a Due date with the browser's date picker → each is saved. Type only part of a date and save → the task keeps the date it had | manual |
| M2 | E4–E8, D5, D6 | At desktop and mobile widths, look at tasks with a future Do date, a Do date of today, a Due date more than 3 days away, a Due date within 3 days, and an overdue Due date → the Do notes are grey and blue, and the Due notes grey, amber and red, each with at least 4.5:1 contrast. A long title is cut off without hiding the dates | manual |
| M3 | E3, E9–E16, D15 | Go to Today and Upcoming with `g t` and `g u`, from the sidebar, and from the mobile menu; reload each → the same view shows. Check the messages when they're empty, the order, Upcoming's day headings and each task's list name, and that a Someday task with dates is in neither. In each view, with a task that has both dates: complete, drop and move it to Waiting → it stays; move it to Someday → it leaves; undo and redo each → it keeps its dates. Do this with the keys, then with the checkbox, the mobile buttons and the toast's Undo button | manual |
| M4 | E17, E18, D13, D14 | In Next Actions, give a task a future Do date → it goes to the bottom; change it to today → it goes to the top. In Today, change a task's only date to next week → it leaves. In Upcoming, clear a task's only date → it leaves. In an Inbox that has a task with a future Do date, capture a new task → it appears above that one | manual |
| M5 | E19–E23 | Using a copy of a database from before this spec, check the day headings in Completed and Dropped. Edit a task dropped on an earlier day → it stays under that day. Restore a dropped task and undo it → it's back under its original day. Set the browser to a timezone where it's a different day → the headings don't change | manual |
| M6 | E23, E24, D12 | Start the built app, then the Docker container, with `TZ` not set, set to Europe/London, and set to Europe/Londn → the first two start; the last stops with an error naming "Europe/Londn" | manual |
| M7 | E25 | Run the server with `TZ` set to Pacific/Pago_Pago and leave a tab open. Restart it with Pacific/Kiritimati, which is 25 hours ahead, and come back to the tab → the view shows the new day | manual |

## 3. Steps
The T and M numbers are the tests in section 2 that each step makes pass.

1. **Date and timezone rules, and saving dates:** T1, T2, T4, T11, T12, T13
2. **Dropped time, from the database to undo:** T3, T9, T10, T15, T16, T43
3. **Today and Upcoming rules:** T5, T6, T7, T8
4. **API, `TZ` setting, and the order in Inbox, Next Actions, Waiting and Someday:** T14, T17, T18, T19, T20, M6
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
  - Docs: DECISIONS.md entries for dates as plain days, `TZ`, Today and Upcoming filtered in Go, the new order in Inbox, Next Actions, Waiting and Someday, and `dropped_at`. ARCHITECTURE.md for the API, data and where date rules live.

## Changes during the build
- **Darker colours for date notes (step 5):** the app's usual grey and blue don't reach the 4.5:1 contrast that check M2 asks for, so date notes use slightly darker shades of grey, blue, amber and red.
- **Opening a second task while the first is saving (step 7):** this closed the second task's editor. It was an old bug, but waiting for the view to reload would have made it more likely, so it's fixed here with its own test.
- **How the manual checks were run:** in headless Chrome, driven by a temporary script that isn't in the repo. It sends real touch events, so swipes were checked too. The browser's calendar pop-up can't be seen that way, so dates were typed into the fields.
- **Code review fixes, each with a test:**
  - If the view failed to load the new day, it stayed on the old one. It now tries again the next time you come back to the tab.
  - A reload could close an editor you had just opened and lose what you'd typed. It now waits until that editor is closed.
  - A reload could show a task you had just completed as open again. The view is now fetched again if something changed in the meantime.
  - Clearing a date with the keyboard moved the focus out of the editor, so the next key could act on the task. The focus now goes to the date field.
  - A task completed, given a new date and then reopened stayed in its old place. The view now reloads when it's reopened, as it does after any other date change (D4 in section 1).
