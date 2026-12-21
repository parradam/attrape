# 001c — Plan

**Spec:** 001c-spec.md
**Status:** Built

## 1. Decisions for you
- D1. How undo and redo reach the server. **Recommend:** one new action, "revert". Sending the opposite action isn't exact: undoing a reopen by completing again gives the task a new completed time, so it jumps to the top of Completed, and undoing a restore by dropping again does the same in Dropped (E11). Revert takes the task's state before and after a change (status, list, completed time and updated time) and puts the earlier one back. Redo is the same call the other way round. The server checks the rules; the browser only remembers the steps. No new dependency or table.
- D2. Undoing a task that has changed since, for example one reopened on another device. **Recommend:** the server refuses if the task's status, list or completed time no longer match what the change left. The toast says "Can't undo: the task has changed", and that step is removed from the history.
- D3. Editing a task's title or description between a change and its undo. **Recommend:** the undo still goes through and the edit is kept. The task keeps the time of the edit as its updated time, so in Dropped it stays at the top, as editing already does there.
- D4. A key that does nothing, such as `c` on a done task. **Recommend:** no toast and no undo step, because nothing changed.
- D5. Where the history lives. **Recommend:** above the views, so `g n` followed by `u` still works (E15). The toast belongs to the view, so it goes when you change view; `u` and `r` still work after that.
- D6. Toast timing. **Recommend:** one toast at a time; a new one replaces the one showing. A change toast with Undo lasts 5 seconds (E9). The undone, redone, "Can't undo" and "Nothing to undo/redo" toasts last 2 seconds, like "Added to Inbox", which is unchanged and has no Undo button.
- D7. Toast wording. **Recommend:** "Moved to Waiting", "Completed", "Dropped", "Reopened", "Restored", each with an Undo button; then "Undone: moved to Waiting" or "Redone: completed", with no button. Refusals and empty history use the wording in D2 and E18.
- D8. The "Go to…" hint. **Recommend:** `g` waits 1 second for the next key (E2, E4). The hint is a small pill in the same place as the toast, covering any toast while it shows.
- D9. The overlay's look. **Recommend:** a centred panel over a dimmed page, titled "Keyboard shortcuts". Each row shows the key in a small key cap next to what it does. The go-to and move rows come from the views table, so they can't drift from the real keys.
- D10. While a task has a change waiting for the server, `u` and `r` are ignored too, as further changes to that task already are (extending E21).
- D11. Where a task goes after undo or redo. **Recommend:** the same rules as the original change. Undoing or redoing a move takes the task out of the view, or brings it back in, straight away. Undoing or redoing a complete, drop, reopen or restore leaves it in place, styled, until reload (E13 and 001b).
- D12. Undo or redo fails for another reason, such as a network error. **Recommend:** the error shows in the page's error banner, as a failed change does now, and the step stays in the history so `u` or `r` can try again.

## 2. Test cases

| ID | Covers | Given → when → then | Level |
|----|--------|---------------------|-------|
| T1 | E11 | Table: a done, dropped or open task in each list → revert from its current state to an earlier one → status, list, completed time and updated time are exactly the earlier ones | domain |
| T2 | E11, D2 | A task whose status, list or completed time differs from the "from" state → revert → refused as changed, and the task is unchanged | domain |
| T3 | D3 | A task edited since the change (newer updated time, same status and list) → revert → status and list go back; the edit's title and updated time are kept | domain |
| T4 | E11 | A "to" state that isn't valid (unknown status or list, done with no completed time, open with one) → revert → refused as invalid, task unchanged | domain |
| T5 | E11 | Complete a task through the API, then revert it to its earlier state → reading the views shows it open in its old list with its old updated time; Completed no longer shows it | HTTP |
| T6 | E11 | Reopen a done task through the API, then revert → it's back in Completed with its original completed time, in its old position among other done tasks | HTTP |
| T7 | D2 | Revert a task that has changed since → 409 with a message; an invalid state → 400; an unknown task → 404 | HTTP |
| T8 | E9, D7 | Move, complete, drop, reopen and restore each produce the right wording for the toast, the undone message and the redone message | UI |
| T9 | E15, E16, E17 | History: record three changes, undo twice, redo once → each step reverts the right change in the right direction; a new change after an undo leaves nothing to redo | UI |
| T10 | E9 | In the Inbox, press `w` on a task → toast "Moved to Waiting" with an Undo button; it's still there at 4.9 seconds and gone at 5 seconds | UI |
| T11 | E9 | Complete by key, checkbox and swipe; drop by key and the mobile button; reopen and restore → each shows its toast with Undo | UI |
| T12 | D4 | Press `c` on a done task and the server returns it unchanged → no toast; `u` then shows "Nothing to undo" | UI |
| T13 | E10, E12 | In the Inbox, move a task to Waiting, then press `u` → the revert is sent; the task is back between the same neighbouring tasks as before the move, and selected; toast "Undone: moved to Waiting" | UI |
| T14 | E10 | Same as T13, but click the toast's Undo button instead of pressing `u` → same result | UI |
| T15 | E13 | Table: in the Inbox, complete or drop a task (it stays, styled), press `u` → it stays in place and looks open | UI |
| T16 | E13 | Table: in Completed, reopen a task, or in Dropped, restore one; press `u` → it stays in place and looks done or dropped again | UI |
| T17 | E14, E15 | Move a task out of the Inbox, change view, press `u` → the revert is sent; the current view's list is unchanged; toast "Undone: moved to Next Actions" | UI |
| T18 | E15 | Make two changes, press `u` twice → both are reverted, newest first; a third `u` shows "Nothing to undo" | UI |
| T19 | E16 | Undo a move, press `r` → the move is redone and the task leaves the view; toast "Redone: moved to Waiting" | UI |
| T20 | E17 | Undo a change, make a new one, press `r` → "Nothing to redo" | UI |
| T21 | E18 | Fresh page → `u` shows "Nothing to undo"; `r` shows "Nothing to redo" | UI |
| T22 | E19 | Make a change, remount the app as a reload would → `u` shows "Nothing to undo" | UI |
| T23 | E20 | Typing `u` and `r` in the task editor and in quick capture → the letters are typed and nothing is undone | UI |
| T24 | E21, D10 | Press `u` while the revert is still waiting for the server, then `u` and `r` again → only one revert is sent | UI |
| T25 | D2 | The server refuses an undo as changed → toast "Can't undo: the task has changed"; the next `u` goes to the step before | UI |
| T26 | E1 | For each view: press `g` then its key → navigates to that view's path | UI |
| T27 | E2, E4 | Press `g` → "Go to…" hint shows; at 1 second with no key it goes, and a following `n` moves the selected task as normal | UI |
| T28 | E3 | With a task selected in the Inbox, press `g` then `n` → navigates to Next Actions and no move is sent | UI |
| T29 | E4 | Press `g` then `x`, and `g` then Escape → no navigation, nothing else happens, and the hint goes | UI |
| T30 | E5 | Typing `g` then `n` in the task editor and in quick capture → both letters typed, no navigation | UI |
| T31 | E6 | Press `?` → a "Keyboard shortcuts" dialog lists every key in the six groups, including each view's go-to and move key | UI |
| T32 | E7 | Click "Keyboard shortcuts" in the sidebar → the same dialog opens | UI |
| T33 | E8 | With the dialog open: Escape, `?` and clicking outside each close it | UI |
| T34 | E8 | With the dialog open, press `j`, `n`, `u` and `g i` → nothing is selected, moved, undone or navigated | UI |
| T35 | E20 | Press ⌘Z while editing a task's title → no revert is sent and the key press isn't blocked | UI |
| T36 | D11 | In the Inbox, complete a task, undo, then press `r` → it stays in place, struck through again; toast "Redone: completed" | UI |
| T37 | D12 | Undo fails with a network error → the error banner shows it; the next `u` tries the same step again | UI |
| M1 | E1–E5 | Run the app; `g` then each view key; check the hint appears and goes away; `g x` does nothing | manual |
| M2 | E6–E8 | Open the overlay with `?` and from the sidebar; close it all three ways; at a mobile width the sidebar link isn't shown | manual |
| M3 | E9–E19 | Move, complete and drop tasks; undo with `u` and the toast button, across a view change; redo; check Completed order after undoing a reopen; ⌘Z still undoes typing in the editor; reload and check `u` says "Nothing to undo" | manual |
| M4 | E9, E10 | At a mobile width, swipe to complete, then tap Undo in the toast | manual |

## 3. Steps
1. **Domain revert:** T1, T2, T3, T4
2. **Revert endpoint:** T5, T6, T7
3. **Undo history and wording:** T8, T9
4. **Undo and redo in the views:** T10–T25, T35–T37, M3, M4
5. **Go-to keys:** T26–T30, M1
6. **Shortcut overlay:** T31–T34, M2
7. **Docs:** DECISIONS.md and ARCHITECTURE.md

## 4. Technical notes
- **Data:** no migration. `UpdateTask` already writes status, list, `completed_at` and `updated_at`.
- **Interfaces:**
  - Domain: `type State struct { Status; List; CompletedAt *time.Time; UpdatedAt time.Time }` (JSON `status`, `list`, `completed_at`, `updated_at`); `(*Task).State() State`; `(*Task).Revert(from, to State) error`, which returns `ErrChanged` when status, list or completed time differ from `from`, and `ErrInvalidState` for an impossible `to`. It sets `UpdatedAt` to `to.UpdatedAt` only if the task's matches `from.UpdatedAt` (D3).
  - HTTP: `POST /api/tasks/{id}/revert {from, to} → Task`. `writeError` maps `ErrChanged` to 409 and `ErrInvalidState` to 400.
  - Frontend:
    - `tasksApi.revert(id, from, to)`.
    - `features/undo/useUndoHistory()`, used in `App`, gives `record(before, after)`, `undo()`, `redo()` and `busy`. Each step stores the task id, the before and after states and its wording. `undo` and `redo` return the task the server sends back, or the message to show.
    - `features/undo/describe.ts`: `describeChange(before, after)` gives the wording (D7).
  - `useShortcuts` gains two-key sequences such as `"g n"`, an `enabled` flag, and the prefix that is waiting, which drives the hint.
  - `Toast` takes an optional `duration` and an optional action, `{ label, onClick }`.
  - `ViewPage` gets the history and `onShowShortcuts` as props. One function places a task the server returned, for changes and for undo and redo (D11). When the list changed, it removes the task if it's shown and no longer belongs, or refetches the view and selects the task if it now belongs here and isn't shown. When only the status changed, it replaces the task in place if it's shown.
  - `features/shortcuts/ShortcutsOverlay.tsx`: a `<dialog>` built from `views.ts` plus a static list. Its open state lives in `App`, so both the `?` key and the sidebar link reach it.
- **Files:**
  - Go: `internal/domain/task.go` and its tests; `internal/httpapi/handlers.go` and its tests.
  - Web, changed: `web/src/api/tasks.ts`, `hooks/useShortcuts.ts` and its tests, `components/Toast.tsx`, `features/views/ViewPage.tsx` and its tests, `features/views/Sidebar.tsx`, `App.tsx`.
  - Web, new: `features/undo/` (hook, wording, tests), `features/shortcuts/` (overlay and tests), and an `App.test.tsx` for T22, T26 and T32.
  - Docs: DECISIONS.md entries for revert as one exact action that the server checks, and for history kept only in the browser. ARCHITECTURE.md gets the endpoint and the new feature folders.

## Changes during the build
- **Overlay element (step 6):** the overlay is a `div` with `role="dialog"` over a backdrop, like `QuickCapture`, not the `<dialog>` element section 4 named. That matches the existing dialog and works in jsdom. It behaves as planned.
- **Sequence state (step 5):** `useShortcuts` keeps the waiting first key in a ref as well as in state, so a second key arriving before a re-render still finishes the sequence.
- **The hint hides the toast (found in M1):** with both showing, the toast's edges showed around the narrower "Go to…" pill. The toast is now hidden while the hint shows and comes back after, which is what D8 meant by covering it. Fixed in its own commit with a test.
- **Optional props:** `ViewPage`'s `shortcutsEnabled` and `onShowShortcuts` are optional, so tests can render it without an overlay.
- **M4:** the browser tool can only send mouse events, so the swipe in M4 was checked by T11 only. On a mobile-width page, tapping the checkbox and then the toast's Undo was checked by hand.

- **Code review fixes:** changes now wait while an undo or redo is in flight, as `u` and `r` already waited for changes (extending D10), and the history takes a step off before the request so a change made meanwhile can't scramble it. Undoing a reopen or restore now brings the task back into Completed or Dropped even after it has left the list. The server's revert also refuses a missing updated or completed time, and a list change on a done or dropped task.
- **Longer go-to wait and a cool-off (asked for after review):** `g` now waits 1.5 seconds, not the 1 second in D8. If it times out, keys are ignored for 0.25 seconds more, so a late `d` meant for `g d` doesn't drop the task. A finished go-to has no cool-off. The spec's E2 and E4 now say a second and a half, and new example E22 covers the cool-off. T27 now checks 1.5 seconds and waits out the cool-off. New tests: T38 (E22) checks that a `d` just after `g` times out doesn't drop the task, but one after the cool-off does; T39 (E22) checks that the cool-off ignores keys for 0.25 seconds and doesn't follow a finished sequence (hook tests).

