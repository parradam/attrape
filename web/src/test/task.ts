import type { Task, TaskDates, ViewData } from "../api/tasks";

// task builds an open Inbox task for tests.
export function task(id: number, title: string, extra: Partial<Task> = {}): Task {
  return {
    id,
    title,
    description: "",
    status: "open",
    list: "inbox",
    project_id: null,
    area_id: null,
    do_at: null,
    due_at: null,
    completed_at: null,
    dropped_at: null,
    created_at: "2026-10-24T09:00:00.000000Z",
    updated_at: "2026-10-24T09:00:00.000000Z",
    dates: dates(),
    ...extra,
  };
}

// dates builds what the server works out from a task's dates, by default for a
// task with none.
export function dates(extra: Partial<TaskDates> = {}): TaskDates {
  return {
    do_arrived: false,
    due_in_days: null,
    due_warning: false,
    in_today: false,
    upcoming_on: null,
    closed_on: null,
    ...extra,
  };
}

// viewData builds a view's response, on Monday 1 March 2027 unless told
// otherwise.
export function viewData(tasks: Task[], today = "2027-03-01"): ViewData {
  return { today, tasks };
}
