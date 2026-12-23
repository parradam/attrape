# 001d — Dates

**Status:** Ready

## Goal
I can give a task a Do date and a Due date, see what needs attention today and what's coming up, and get a warning before something is due.

- **Do** is the day I plan to do it.
- **Due** is the day it has to be done by.

## Examples
In these examples, today is Monday 1 March 2027.

### Setting dates
- [ ] E1. A task's editor has a Do field and a Due field, on desktop and mobile. Each opens the browser's date picker, can be cleared, and saves with the rest of the editor.
- [ ] E2. Both dates are optional and are whole days, with no time. Any date is allowed, including one in the past, or a Do date after the Due date.
- [ ] E3. Completing, dropping, reopening, restoring or moving a task keeps its dates, and so does undoing or redoing any of those.

### Dates on a task
- [ ] E4. In every view except Today, an open task with a future Do date shows it, for example "Fri 5 Mar". Once the date has arrived or passed, it shows "Today" instead. In Today, the Do date isn't shown.
- [ ] E5. An open task with a Due date more than 3 days away shows a flag and the date, for example "Due Tue 9 Mar".
- [ ] E6. From 3 days before the Due date, the flag and note stand out and count down: "Due in 3 days", "Due in 2 days", "Due tomorrow", "Due today". After that they turn red: "1 day overdue", "2 days overdue".
- [ ] E7. A done or dropped task shows its Due date as a plain, muted date, with no countdown or red, and doesn't show its Do date.
- [ ] E8. Dates in another year include the year, for example "Wed 5 Jan 2028".

### Today and Upcoming
- [ ] E9. Today and Upcoming are in the sidebar and the mobile menu, between Inbox and Next Actions. Each has its own URL, which survives a reload.
- [ ] E10. `g t` goes to Today and `g u` goes to Upcoming. Both are in the shortcut overlay. On its own, `t` does nothing and `u` is still Undo.
- [ ] E11. The table below decides whether an open task is in Today, Upcoming or both. This covers tasks in Inbox, Next Actions and Waiting. Someday tasks are never in Today or Upcoming, whatever their dates; their dates show only on the task itself.
- [ ] E12. Tasks in Today and Upcoming are also still in their own list, and show that list's name, as in Completed.
- [ ] E13. Today shows tasks with a Due warning first, soonest Due first, then the rest, earliest Do date first.
- [ ] E14. Upcoming groups tasks under day headings, soonest first, with no cut-off: "Tomorrow", then "Wed 3 Mar" and so on. Days with no tasks have no heading. A task appears once, under the earlier of its future dates.
- [ ] E15. With nothing to show, Today says "Nothing for today." and Upcoming says "Nothing coming up."
- [ ] E16. The keys, swipes and buttons for tasks work in Today and Upcoming as they do elsewhere. A completed or dropped task stays in place until reload. A task moved to Inbox, Next Actions or Waiting stays too, showing its new list. A task moved to Someday leaves straight away, and undoing the move brings it back.

| # | Do | Due | Today | Upcoming |
|---|----|-----|-------|----------|
| R1 | None | None | No | No |
| R2 | Today or earlier | None | Yes | No |
| R3 | Future | None | No | Yes, under Do |
| R4 | None | More than 3 days away | No | Yes, under Due |
| R5 | None | 1 to 3 days away | Yes, with the warning | Yes, under Due |
| R6 | None | Today or overdue | Yes, with the warning | No |
| R7 | Today or earlier | More than 3 days away | Yes | Yes, under Due |
| R8 | Future | More than 3 days away | No | Yes, under the earlier date |
| R9 | Future | 1 to 3 days away | Yes, with the warning | Yes, under the earlier date |
| R10 | Future | Today or overdue | Yes, with the warning | Yes, under Do |
| R11 | Today or earlier | 1 to 3 days away | Yes, with the warning | Yes, under Due |
| R12 | Today or earlier | Today or overdue | Yes, with the warning | No |

### Order in lists
- [ ] E17. Inbox, Next Actions, Waiting and Someday keep showing tasks with a future Do date. Tasks whose Do date has arrived come first, then tasks with no Do date, then tasks with a future Do date, soonest first. So "Book MOT", with Do set to Fri 5 Mar, sits at the bottom of Next Actions until then, and at the top from that day.
- [ ] E18. Saving a new date moves the task to its new place in the view straight away and keeps it selected. If it no longer belongs in Today or Upcoming, it leaves, and the selection moves on as it does after a move.

### Completed and Dropped
- [ ] E19. Completed groups tasks under the day they were completed, newest first: "Today", "Yesterday", then "Fri 26 Feb" and so on.
- [ ] E20. Dropped does the same, using the day each task was dropped. Editing a dropped task no longer moves it to the top.
- [ ] E21. Tasks dropped before this spec use the time they were last updated, as that's the closest thing recorded.
- [ ] E22. Undoing a restore puts the task back in Dropped under its original day, in its old position.

### What counts as today
- [ ] E23. A `TZ` setting on the server, such as `Europe/London`, decides when a day starts and ends, whatever timezone the browser is in. With that setting, a task completed at 00:30 on 1 July is under 1 July, though it's still 30 June in UTC.
- [ ] E24. Without `TZ`, days follow UTC. If `TZ` isn't a real timezone, the server doesn't start, and the error names the bad value.
- [ ] E25. When I come back to a tab left open past midnight, the view updates to the new day.

## Not in this spec
- Times of day, reminders and notifications
- Repeating tasks
- Shortcuts for setting dates, typed dates such as "tomorrow", and dates in quick capture
- Undoing a change to a date (it's an edit, and 001c doesn't undo edits)
- Changing the 3-day warning, for one task or for all of them
- Counts in the sidebar
- Anything in `specs/ROADMAP.md` after 001d

## Open questions
None.
