import type { Task } from "../../api/tasks";
import { FlagIcon } from "../../components/icons";
import { doNote, dueNote } from "./dates";

type Props = {
  task: Task;
  // today is the day the view is for.
  today: string;
};

const dueColours = {
  plain: "text-note",
  warning: "text-warning",
  overdue: "text-overdue",
  closed: "text-note",
};

// DateNotes is the small line under a task's title: its Do date, then its Due
// date with a flag. It's empty for a task with no dates.
export function DateNotes({ task, today }: Props) {
  const doDate = doNote(task, today);
  const due = dueNote(task, today);
  if (!doDate && !due) return null;

  return (
    <div className="flex gap-3 text-xs">
      {doDate && <span className={doDate.arrived ? "text-today" : "text-note"}>{doDate.text}</span>}
      {due && (
        <span className={`flex items-center gap-1 ${dueColours[due.tone]}`}>
          {due.tone !== "closed" && <FlagIcon className="size-3" />}
          {due.text}
        </span>
      )}
    </div>
  );
}
