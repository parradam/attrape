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

  // step reverts the latest step on from, then moves it onto to.
  async function step(
    from: Step[],
    to: Step[],
    direction: "undo" | "redo",
  ): Promise<UndoResult | null> {
    if (busy) return null;
    const s = from.at(-1);
    if (!s) return { message: direction === "undo" ? "Nothing to undo" : "Nothing to redo" };
    busy = true;
    try {
      const [fromState, toState] = direction === "undo" ? [s.after, s.before] : [s.before, s.after];
      const task = await tasksApi.revert(s.id, fromState, toState);
      from.pop();
      to.push(s);
      return {
        task,
        message: direction === "undo" ? describeUndo(s.label) : describeRedo(s.label),
      };
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        from.pop();
        return { message: `Can't ${direction}: the task has changed` };
      }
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
    undo: () => step(undone, redone, "undo"),
    redo: () => step(redone, undone, "redo"),
  };
}
