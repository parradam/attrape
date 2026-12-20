import type { Task } from "../../api/tasks";
import { viewById } from "../views/views";

// describeChange gives the toast wording for a move or status change, such as
// "Moved to Waiting" or "Restored", or null if the change did nothing.
export function describeChange(before: Task, after: Task): string | null {
  if (before.status !== after.status) {
    if (after.status === "done") return "Completed";
    if (after.status === "dropped") return "Dropped";
    return before.status === "dropped" ? "Restored" : "Reopened";
  }
  if (before.list !== after.list) return `Moved to ${viewById[after.list].title}`;
  return null;
}

// describeUndo gives the wording once a change is undone: "Undone: completed".
export function describeUndo(label: string): string {
  return `Undone: ${lowerFirst(label)}`;
}

// describeRedo gives the wording once a change is redone: "Redone: completed".
export function describeRedo(label: string): string {
  return `Redone: ${lowerFirst(label)}`;
}

function lowerFirst(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}
