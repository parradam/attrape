import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { errorMessage } from "../../api/client";
import { tasksApi, type Task, type TaskChanges, type ViewData } from "../../api/tasks";
import { useShortcuts } from "../../hooks/useShortcuts";
import { AddButton } from "../../components/AddButton";
import { Toast } from "../../components/Toast";
import { QuickCapture } from "../tasks/QuickCapture";
import { dayHeading } from "../tasks/dates";
import { TaskRow } from "../tasks/TaskRow";
import type { UndoHistory } from "../undo/useUndoHistory";
import { ViewMenu } from "./ViewMenu";
import { viewById, views, type View } from "./views";

type Props = {
  view: View;
  onNavigate: (path: string) => void;
  history: UndoHistory;
  // shortcutsEnabled is false while something above the page, such as the
  // shortcut overlay, has the keyboard.
  shortcutsEnabled?: boolean;
  onShowShortcuts?: () => void;
};

// ViewPage lists the tasks in one view, under day headings in Upcoming, Completed and Dropped. A task completed, dropped, reopened
// or restored here stays in place, styled, until the next load, when the
// server shows it in its new view. A moved task leaves the view straight away.
//
// Changes wait for the server and show the task it returns, so the rules
// about which changes do nothing (such as moving a done task) live only on
// the server.
export function ViewPage({
  view,
  onNavigate,
  history,
  shortcutsEnabled = true,
  onShowShortcuts,
}: Props) {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  // latest is tasks without waiting for a render, for code that runs after a
  // request.
  const latest = useRef<Task[]>([]);
  // today is the day the tasks were loaded for.
  const [today, setToday] = useState("");
  // days is the day each task was under when the view loaded, for the views
  // with day headings. A status change doesn't move a task until the next load.
  const [days, setDays] = useState(new Map<number, string>());
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [capturing, setCapturing] = useState(false);
  // toast.id restarts the toast when the same message is shown again. A toast
  // for a change has an Undo button and shows for longer.
  const [toast, setToast] = useState<{ id: number; message: string; undo?: boolean } | null>(null);
  const toastCount = useRef(0);
  // pending holds tasks with a change in flight; further changes wait.
  const pending = useRef(new Set<number>());
  // undoing is true while an undo or redo is waiting for the server.
  const undoing = useRef(false);

  // edits counts changes to the tasks shown, so load can tell if one happened
  // while it was waiting.
  const edits = useRef(0);
  // editing is editingId without waiting for a render, like latest.
  const editing = useRef<number | null>(null);
  // misplaced holds done and dropped tasks whose dates changed while they were
  // still shown. Reopened, they no longer go where they are.
  const misplaced = useRef(new Set<number>());

  function updateTasks(tasks: Task[]) {
    edits.current += 1;
    latest.current = tasks;
    setTasks(tasks);
  }

  function edit(id: number | null) {
    editing.current = id;
    setEditingId(id);
  }

  // load fetches the view, again if a task changed while it was waiting, as the
  // answer could be from before the change.
  const load = useCallback(async () => {
    for (;;) {
      const before = edits.current;
      const data = await tasksApi.view(view.id);
      if (edits.current === before) return data;
    }
  }, [view.id]);

  const show = useCallback(
    (data: ViewData) => {
      latest.current = data.tasks;
      misplaced.current.clear();
      setTasks(data.tasks);
      setToday(data.today);
      setDays(
        new Map(
          data.tasks.flatMap((t) => {
            const day = dayIn(view, t);
            return day ? [[t.id, day]] : [];
          }),
        ),
      );
    },
    [view],
  );

  useEffect(() => {
    load().then(
      (data) => show(data),
      (err: unknown) => setError(errorMessage(err)),
    );
  }, [load, show]);

  // stale is true when the view should reload once no editor is open: when the
  // server's day has moved on, or a reload was held back.
  const [stale, setStale] = useState(false);

  // Coming back to the tab checks for a new day. On the same day the view stays
  // as it is, so tasks just completed don't vanish. With no connection there's
  // nothing to do; the next visit checks again.
  const checkDay = useEffectEvent(() => {
    if (document.visibilityState !== "visible" || !today) return;
    tasksApi.view(view.id).then(
      (data) => data.today !== today && setStale(true),
      () => undefined,
    );
  });

  useEffect(() => {
    window.addEventListener("focus", checkDay);
    document.addEventListener("visibilitychange", checkDay);
    return () => {
      window.removeEventListener("focus", checkDay);
      document.removeEventListener("visibilitychange", checkDay);
    };
  }, []);

  // Opening an editor before the reload arrives cancels it, and closing the
  // editor starts it again. After a failure, the next visit to the tab checks
  // for a new day again.
  useEffect(() => {
    if (!stale || editingId !== null) return;
    let cancelled = false;
    load()
      .then(
        (data) => !cancelled && show(data),
        (err: unknown) => !cancelled && setError(errorMessage(err)),
      )
      .finally(() => !cancelled && setStale(false));
    return () => {
      cancelled = true;
    };
  }, [stale, editingId, load, show]);

  // Move the selection by step, starting from the top if nothing is selected.
  function move(step: number) {
    if (!tasks?.length) return;
    const i = tasks.findIndex((t) => t.id === selectedId);
    const next = i === -1 ? 0 : Math.min(Math.max(i + step, 0), tasks.length - 1);
    setSelectedId(tasks[next].id);
  }

  const selected = tasks?.find((t) => t.id === selectedId);

  // The lists a task can be moved to, from the views of open tasks.
  const lists = views.flatMap(({ list, title, key }) => (list ? [{ list, title, key }] : []));

  // i, n, w and s move the selected task to that view's list.
  const moveKeys = Object.fromEntries(
    lists.map(({ key, list }) => [
      key,
      () => selected && void change(selected, (id) => tasksApi.move(id, list)),
    ]),
  );

  // g plus a view's key goes to that view.
  const goKeys = Object.fromEntries(
    views.map(({ key, path }) => [`g ${key}`, () => onNavigate(path)]),
  );

  const { prefix } = useShortcuts(
    {
      q: () => setCapturing(true),
      j: () => move(1),
      k: () => move(-1),
      ArrowDown: () => move(1),
      ArrowUp: () => move(-1),
      c: () => selected && void change(selected, tasksApi.complete),
      d: () => selected && void change(selected, tasksApi.drop),
      o: () => selected && void change(selected, tasksApi.reopen),
      u: () => void step("undo"),
      r: () => void step("redo"),
      ...moveKeys,
      ...goKeys,
      "?": () => onShowShortcuts?.(),
      Enter: () => selected && edit(selected.id),
      Escape: () => setSelectedId(null),
    },
    { enabled: shortcutsEnabled },
  );

  function replace(task: Task) {
    updateTasks(latest.current.map((t) => (t.id === task.id ? task : t)));
  }

  // toggle is the checkbox and swipe: complete an open task, or reopen or
  // restore a done or dropped one.
  function toggle(task: Task) {
    void change(task, task.status === "open" ? tasksApi.complete : tasksApi.reopen);
  }

  function showToast(message: string, undo = false) {
    toastCount.current += 1;
    setToast({ id: toastCount.current, message, undo });
  }

  // change sends a change to the server, shows the task it returns, and
  // records it so it can be undone.
  async function change(task: Task, call: (id: number) => Promise<Task>) {
    if (pending.current.has(task.id) || undoing.current) return;
    pending.current.add(task.id);
    try {
      const updated = await call(task.id);
      setError("");
      place(updated);
      const label = history.record(task, updated);
      if (label) showToast(label, true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      pending.current.delete(task.id);
    }
  }

  // step undoes or redoes the latest change, in any view. It does nothing
  // while a change is waiting for the server, and changes wait for it.
  async function step(direction: "undo" | "redo") {
    if (pending.current.size > 0 || undoing.current) return;
    undoing.current = true;
    try {
      const result = await (direction === "undo" ? history.undo() : history.redo());
      if (!result) return;
      setError("");
      if (result.task) place(result.task);
      showToast(result.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      undoing.current = false;
    }
  }

  // belongsHere reports whether this view would list the task on a reload.
  function belongsHere(task: Task): boolean {
    if (view.list) return task.status === "open" && task.list === view.list;
    if (view.id === "today") return task.dates.in_today;
    if (view.id === "upcoming") return task.dates.upcoming_on !== null;
    return view.id === (task.status === "done" ? "completed" : task.status);
  }

  // leaves reports whether a task the server returned should go straight away:
  // from a list, when it's in another one; from Today or Upcoming, when it's
  // still open but no longer belongs, as after moving it to Someday.
  function leaves(task: Task): boolean {
    if (view.list) return task.list !== view.list;
    return !view.closed && task.status === "open" && !belongsHere(task);
  }

  // place shows a task the server returned.
  // When it no longer belongs in this view, it leaves, and the selection
  // moves to the next task down, or the one above if it was the last. When a
  // task now belongs here but isn't shown, as after undoing a move, or undoing
  // a reopen once the task has left Completed, the view reloads to put it in
  // its place, and it's selected. A status change leaves the task in place
  // until the next load, unless its dates changed while it was done or dropped.
  function place(task: Task) {
    const before = latest.current;
    const shown = before.some((t) => t.id === task.id);
    if (leaves(task)) {
      if (!shown) return;
      const after = before.filter((t) => t.id !== task.id);
      updateTasks(after);
      selectNeighbour(task.id, before, after);
    } else if (shown) {
      replace(task);
      if (task.status === "open" && misplaced.current.has(task.id)) void reload(task);
    } else if (belongsHere(task)) {
      void reload(task, { select: true });
    }
  }

  // selectNeighbour moves the selection off a task that has gone: to the next
  // task down, or the one above if it was the last.
  function selectNeighbour(id: number, before: Task[], after: Task[]) {
    const i = before.findIndex((t) => t.id === id);
    const stillHere = (t: Task) => after.some((a) => a.id === t.id);
    const neighbour =
      before.slice(i + 1).find(stillHere) ?? before.slice(0, i).filter(stillHere).at(-1);
    setSelectedId((selected) => (selected === id ? (neighbour?.id ?? null) : selected));
  }

  // save sends an edit and returns the saved task. A new date can move an open
  // task or take it out of the view, so the view reloads. Dates don't affect
  // where a done or dropped task is, until it's reopened.
  async function save(task: Task, changes: TaskChanges): Promise<Task> {
    const saved = await tasksApi.edit(task.id, changes);
    replace(saved);
    const dated = changes.do_at !== undefined || changes.due_at !== undefined;
    if (dated && !view.closed) {
      if (saved.status === "open") await reload(saved);
      else misplaced.current.add(saved.id);
    }
    return saved;
  }

  // reload fetches the view to put a changed task in its place, or take it out.
  // The selection stays on the task, or goes to it with select. While another
  // task is being edited, the reload is held back until that's closed. The
  // change is already saved, so a failure is the page's error.
  async function reload(task: Task, { select = false } = {}) {
    try {
      const data = await load();
      if (editing.current !== null && editing.current !== task.id) {
        setStale(true);
        return;
      }
      const before = latest.current;
      show(data);
      if (!data.tasks.some((t) => t.id === task.id)) {
        selectNeighbour(task.id, before, data.tasks);
      } else if (select) {
        setSelectedId(task.id);
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  // addCaptured puts a new Inbox task after the others with no Do date, above
  // any with a future one, and selects it.
  function addCaptured(task: Task) {
    const before = latest.current;
    const future = before.findIndex((t) => t.do_at !== null && t.do_at > today);
    const i = future === -1 ? before.length : future;
    updateTasks([...before.slice(0, i), task, ...before.slice(i)]);
    setSelectedId(task.id);
  }

  // groups splits the tasks by day heading. A view without them is one group.
  const groups: { day?: string; tasks: Task[] }[] = [];
  for (const task of tasks ?? []) {
    const day = days.get(task.id);
    const last = groups.at(-1);
    if (last && last.day === day) last.tasks.push(task);
    else groups.push({ day, tasks: [task] });
  }
  if (groups.length === 0) groups.push({ tasks: [] });

  return (
    // Clicking anywhere outside a task clears the selection.
    <div
      className="min-h-dvh flex-1"
      onClick={(e) => !(e.target as Element).closest("li") && setSelectedId(null)}
    >
      <main className="mx-auto max-w-2xl px-4 pt-[calc(3rem+env(safe-area-inset-top))] pb-28 md:px-8 md:pt-16">
        <ViewMenu view={view} onNavigate={onNavigate} />

        {error && (
          <p
            role="alert"
            className="mx-3 mb-4 rounded-row bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {error}
          </p>
        )}

        {tasks?.length === 0 && (
          <p className="px-3 pt-16 text-center text-muted">{view.emptyText}</p>
        )}

        {groups.map(({ day, tasks }) => {
          const heading = day && dayHeading(day, today);
          return (
            <section key={day ?? ""} className="mb-5">
              {heading && (
                <h2 className="mb-1 border-b border-line px-3 pb-1 text-sm font-semibold">
                  {heading}
                </h2>
              )}
              <ul aria-label={heading ?? view.title}>
                {tasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    today={today}
                    hideDo={view.id === "today"}
                    selected={selectedId === task.id}
                    editing={editingId === task.id}
                    listLabel={view.list ? undefined : viewById[task.list].title}
                    onSelect={() => setSelectedId(task.id)}
                    onToggle={() => toggle(task)}
                    lists={lists}
                    onMove={(task, list) => void change(task, (id) => tasksApi.move(id, list))}
                    onDrop={(task) => void change(task, tasksApi.drop)}
                    onReopen={(task) => void change(task, tasksApi.reopen)}
                    onOpen={() => edit(task.id)}
                    onSave={(changes) => save(task, changes)}
                    // Another task may have been opened while this one was saving.
                    onClose={() => editing.current === task.id && edit(null)}
                  />
                ))}
              </ul>
            </section>
          );
        })}

        <AddButton onClick={() => setCapturing(true)} />

        {capturing && (
          <QuickCapture
            onClose={() => setCapturing(false)}
            onCreated={(task) => {
              // Quick capture always adds to the Inbox; elsewhere, say so.
              if (view.id === "inbox") {
                addCaptured(task);
              } else {
                showToast("Added to Inbox");
              }
              setCapturing(false);
            }}
          />
        )}

        {prefix === "g" ? (
          <p className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 z-30 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm text-white shadow-card md:bottom-8">
            Go to…
          </p>
        ) : null}

        {toast && (
          <Toast
            key={toast.id}
            message={toast.message}
            onDone={() => setToast(null)}
            durationMs={toast.undo ? 5000 : 2000}
            hidden={prefix === "g"}
            action={toast.undo ? { label: "Undo", onClick: () => void step("undo") } : undefined}
          />
        )}
      </main>
    </div>
  );
}

// dayIn returns the day a task goes under in a view with day headings, or null
// if the view has none.
function dayIn(view: View, task: Task): string | null {
  if (view.closed) return task.dates.closed_on;
  return view.id === "upcoming" ? task.dates.upcoming_on : null;
}
