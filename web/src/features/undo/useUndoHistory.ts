import { useState } from "react";
import { ApiError } from "../../api/client";
import { stateOf, tasksApi, type Task, type TaskState } from "../../api/tasks";
import { describeChange, describeRedo, describeUndo } from "./describe";

// A step is one change that can be undone: the task's state before and after,
// and the toast wording.
type Step = { id: number; before: TaskState; after: TaskState; label: string };

// UndoResult is what undo or redo did: the task the server returned, if it
// changed one, and the message for the toast.
export type UndoResult = { task?: Task; message: string };

export type UndoHistory = {
  record: (before: Task, after: Task) => string | null;
  undo: () => Promise<UndoResult | null>;
  redo: () => Promise<UndoResult | null>;
};

// useUndoHistory remembers the moves and status changes made in this tab, so
// they can be undone and redone. It's lost on reload.
//
// record returns the toast wording for a change, or null if it did nothing.
// undo and redo return null while one is waiting for the server. If the server
// refuses because the task has changed since, the step is dropped. Any other
// error is thrown, and the step is kept to try again.
export function useUndoHistory(): UndoHistory {
  const [history] = useState(newHistory);
  return history;
}

function newHistory(): UndoHistory {
  const undone: Step[] = [];
  let redone: Step[] = [];
  let busy = false;

  // step reverts the latest step that can be undone or redone. It takes the
  // step off before waiting, so a change recorded meanwhile lands on top of the
  // history; then it moves the step across, drops it if the task has changed,
  // or puts it back to try again after any other error.
  async function step(direction: "undo" | "redo"): Promise<UndoResult | null> {
    if (busy) return null;
    const s = (direction === "undo" ? undone : redone).pop();
    if (!s) return { message: direction === "undo" ? "Nothing to undo" : "Nothing to redo" };
    busy = true;
    try {
      const [fromState, toState] = direction === "undo" ? [s.after, s.before] : [s.before, s.after];
      const task = await tasksApi.revert(s.id, fromState, toState);
      (direction === "undo" ? redone : undone).push(s);
      return {
        task,
        message: direction === "undo" ? describeUndo(s.label) : describeRedo(s.label),
      };
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        return { message: `Can't ${direction}: the task has changed` };
      }
      (direction === "undo" ? undone : redone).push(s);
      throw err;
    } finally {
      busy = false;
    }
  }

  return {
    record(before, after) {
      const label = describeChange(before, after);
      if (label) {
        undone.push({ id: after.id, before: stateOf(before), after: stateOf(after), label });
        redone = [];
      }
      return label;
    },
    undo: () => step("undo"),
    redo: () => step("redo"),
  };
}
