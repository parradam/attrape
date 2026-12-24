import { request } from "./client";

export type Status = "open" | "done" | "dropped";

// List is where a task belongs. Done and dropped tasks keep theirs.
export type List = "inbox" | "next" | "waiting" | "someday";

// ViewName names a view: one of the four lists, or Completed or Dropped.
export type ViewName = List | "completed" | "dropped";

export interface Task {
  id: number;
  title: string;
  description: string;
  status: Status;
  list: List;
  project_id: number | null;
  area_id: number | null;
  do_at: string | null;
  due_at: string | null;
  completed_at: string | null;
  dropped_at: string | null;
  created_at: string;
  updated_at: string;
}

// TaskState is the part of a task that moves and status changes affect. Undo
// and redo put a task back to an earlier TaskState with tasksApi.revert.
export type TaskState = Pick<
  Task,
  "status" | "list" | "completed_at" | "dropped_at" | "updated_at"
>;

export function stateOf({ status, list, completed_at, dropped_at, updated_at }: Task): TaskState {
  return { status, list, completed_at, dropped_at, updated_at };
}

export const tasksApi = {
  view: (view: ViewName) => request<Task[]>("GET", `/api/views/${view}`),
  create: (title: string, description: string) =>
    request<Task>("POST", "/api/tasks", { title, description }),
  edit: (id: number, changes: { title?: string; description?: string }) =>
    request<Task>("PATCH", `/api/tasks/${id}`, changes),
  complete: (id: number) => request<Task>("POST", `/api/tasks/${id}/complete`),
  drop: (id: number) => request<Task>("POST", `/api/tasks/${id}/drop`),
  // reopen reopens a done task or restores a dropped one.
  reopen: (id: number) => request<Task>("POST", `/api/tasks/${id}/reopen`),
  move: (id: number, list: List) => request<Task>("POST", `/api/tasks/${id}/move`, { list }),
  // revert puts a task back from one state to another, exactly. The server
  // answers 409 if the task is no longer in the from state.
  revert: (id: number, from: TaskState, to: TaskState) =>
    request<Task>("POST", `/api/tasks/${id}/revert`, { from, to }),
};
