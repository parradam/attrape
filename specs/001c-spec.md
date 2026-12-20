# 001c — Navigation and Undo

**Status:** Ready

## Goal
I can go to any view from the keyboard, see every shortcut in one place, and undo or redo a move or status change I didn't mean.

## Examples

### Go to
- E1. Pressing `g` then `n` goes to Next Actions, the same as clicking it in the sidebar. `g` then `i`, `w`, `s`, `c` or `d` goes to Inbox, Waiting, Someday, Completed or Dropped.
- E2. After `g`, a small "Go to…" hint appears until the next key or about a second has passed.
- E3. `g` followed by `n` moves no task, even with one selected: after `g`, the next key only picks a view.
- E4. `g` followed by any other key, by Escape, or by nothing for about a second does nothing, and the hint goes away.
- E5. `g` does nothing while I'm typing in a field.

### Shortcut overlay
- E6. Pressing `?` opens an overlay listing every shortcut, grouped: go to, move, complete and drop, select and edit, undo and redo, capture.
- E7. A "Keyboard shortcuts" link at the foot of the desktop sidebar opens the same overlay. Mobile has no link.
- E8. Escape, `?` again, or clicking outside closes the overlay. While it's open, other shortcuts do nothing.

### Undo and redo
- E9. Moving, completing, dropping, reopening or restoring a task shows a toast saying what happened, with an Undo button, for example "Moved to Waiting · Undo". It shows on every screen and goes after about 5 seconds.
- E10. Pressing `u`, or the toast's Undo button, reverses the latest change that hasn't been undone. The toast then says what was undone, for example "Undone: moved to Waiting".
- E11. Undo puts the task back exactly as it was. A completed task that's undone is open in its old list. An undone reopen puts the task back in Completed in its old position, not at the top.
- E12. Undoing a move out of the view I'm looking at brings the task back to its usual place in that view, and selects it.
- E13. Undoing a complete, drop, reopen or restore leaves the task where it is until reload, looking as it did before, as 001b does for status changes.
- E14. Undoing a change to a task in another view changes it without leaving the current view; the toast says what was undone.
- E15. Pressing `u` again keeps going back through earlier changes, across view changes, until there are none left.
- E16. Pressing `r` redoes the latest undone change, and the toast says what was redone.
- E17. Making a new change after undoing clears what could be redone.
- E18. Pressing `u` with nothing to undo shows "Nothing to undo", and `r` with nothing to redo shows "Nothing to redo".
- E19. Undo and redo history is gone after a reload.
- E20. `u` and `r` do nothing while I'm typing in a field, and ⌘Z in a field still undoes text as usual.
- E21. While an undo is waiting for the server, pressing `u` or `r` again does nothing.

## Not in this spec
- Undoing edits to a title or description (the field's own ⌘Z covers typing), or a quick capture
- History that survives a reload or is shared between devices
- ⌘Z and ⇧⌘Z for task changes
- The shortcut overlay on mobile
- Anything in `specs/ROADMAP.md` after 001c

## Open questions
None.
