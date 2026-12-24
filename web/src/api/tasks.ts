import { request } from "./client";

export type Status = "open" | "done" | "dropped";

// List is where a task belongs. Done and dropped tasks keep theirs.
export type List = "inbox" | "next" | "waiting" | "someday";

// ViewName names a view: one of the lists, Today, Upcoming, Completed or
// Dropped.
export type ViewName = List | "today" | "upcoming" | "completed" | "dropped";

// TaskDates is what a task's dates mean today, worked out by the server. For a
// done or dropped task only closed_on is set. Days are YYYY-MM-DD.
export interface TaskDates {
  // do_arrived is true from the Do date onwards.
  do_arrived: boolean;
  // due_in_days is negative once the task is overdue.
  due_in_days: number | null;
  due_warning: boolean;
  in_today: boolean;
  // upcoming_on is the day the task is under in Upcoming.
  upcoming_on: string | null;
  // closed_on is the day the task was completed or dropped.
  closed_on: string | null;
}

export interface Task {
  id: number;
  title: string;
  description: string;
  status: Status;
  list: List;
  project_id: number | null;
  area_id: number | null;
  // do_at and due_at are days, as YYYY-MM-DD.
  do_at: string | null;
  due_at: string | null;
  completed_at: string | null;
  dropped_at: string | null;
  created_at: string;
  updated_at: string;
  dates: TaskDates;
}

// ViewData is a view's tasks and the day they were worked out for.
export interface ViewData {
  today: string;
  tasks: Task[];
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

// TaskChanges is an edit: fields left out keep their value, and a null date
// clears it.
export type TaskChanges = Partial<Pick<Task, "title" | "description" | "do_at" | "due_at">>;

export const tasksApi = {
  view: (view: ViewName) => request<ViewData>("GET", `/api/views/${view}`),
  create: (title: string, description: string) =>
    request<Task>("POST", "/api/tasks", { title, description }),
  edit: (id: number, changes: TaskChanges) => request<Task>("PATCH", `/api/tasks/${id}`, changes),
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
