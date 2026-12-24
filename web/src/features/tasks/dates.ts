import type { Task } from "../../api/tasks";

// These functions word dates for display. What a date means, such as whether a
// warning has started, comes from the server in task.dates. Days are YYYY-MM-DD
// and are read as UTC, so the browser's timezone never shifts them.

export type DoNote = { text: string; arrived: boolean };

export type DueNote = { text: string; tone: "plain" | "warning" | "overdue" | "closed" };

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

// formatDay writes a day as "Fri 5 Mar", with the year if it isn't today's.
export function formatDay(day: string, today: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  const text = `${weekdays[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]}`;
  const year = day.slice(0, 4);
  return year === today.slice(0, 4) ? text : `${text} ${year}`;
}

// doNote is the note for an open task's Do date: the day, or "Today" once it
// has arrived.
export function doNote(task: Task, today: string): DoNote | null {
  if (task.status !== "open" || !task.do_at) return null;
  const arrived = task.dates.do_arrived;
  return { text: arrived ? "Today" : formatDay(task.do_at, today), arrived };
}

// dueNote is the note for a task's Due date: the day, or a countdown once an
// open task's warning has started.
export function dueNote(task: Task, today: string): DueNote | null {
  if (!task.due_at) return null;
  const day = `Due ${formatDay(task.due_at, today)}`;
  if (task.status !== "open") return { text: day, tone: "closed" };
  const { due_in_days: days, due_warning: warning } = task.dates;
  if (!warning || days === null) return { text: day, tone: "plain" };
  if (days < 0) {
    return { text: days === -1 ? "1 day overdue" : `${-days} days overdue`, tone: "overdue" };
  }
  const when = days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
  return { text: `Due ${when}`, tone: "warning" };
}

// dayHeading is the heading for a day's tasks: "Today", "Tomorrow",
// "Yesterday" or the day itself.
export function dayHeading(day: string, today: string): string {
  const daysAhead = (Date.parse(day) - Date.parse(today)) / 86_400_000;
  if (daysAhead === 0) return "Today";
  if (daysAhead === 1) return "Tomorrow";
  if (daysAhead === -1) return "Yesterday";
  return formatDay(day, today);
}
