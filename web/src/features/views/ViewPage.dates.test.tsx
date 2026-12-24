import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { stateOf, tasksApi, type List, type Task } from "../../api/tasks";
import { dates, task, viewData } from "../../test/task";
import { useUndoHistory } from "../undo/useUndoHistory";
import { viewById, type View } from "./views";
import { ViewPage as Page } from "./ViewPage";

// These tests cover dates in the views. Today is Monday 1 March 2027.

function ViewPage({ view }: { view: View }) {
  const history = useUndoHistory();
  return <Page view={view} onNavigate={() => undefined} history={history} />;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

let view: ReturnType<typeof vi.fn>;
beforeEach(() => {
  view = vi.spyOn(tasksApi, "view") as ReturnType<typeof vi.fn>;
});

async function show(id: View["id"], tasks: Task[]) {
  view.mockResolvedValue(viewData(tasks));
  render(<ViewPage view={viewById[id]} />);
  if (tasks.length > 0) await screen.findByText(tasks[0].title);
}

function open(title: string) {
  fireEvent.doubleClick(screen.getByText(title));
}

function field(label: string) {
  return screen.getByLabelText<HTMLInputElement>(label);
}

async function pressIn(label: string, key: string) {
  await act(async () => {
    fireEvent.keyDown(field(label), { key });
  });
}

const both = { do_at: "2027-03-05", due_at: "2027-03-09" };

test("the editor saves Do and Due with the title and notes", async () => {
  await show("inbox", [task(1, "Book MOT")]);
  const saved = task(1, "Book the MOT", { ...both, dates: dates({ due_in_days: 8 }) });
  const edit = vi.spyOn(tasksApi, "edit").mockResolvedValue(saved);
  view.mockResolvedValue(viewData([saved]));

  open("Book MOT");
  expect(field("Do").type).toBe("date");
  expect(field("Due").type).toBe("date");
  fireEvent.change(field("Title"), { target: { value: "Book the MOT" } });
  fireEvent.change(field("Do"), { target: { value: both.do_at } });
  fireEvent.change(field("Due"), { target: { value: both.due_at } });
  await pressIn("Due", "Enter");

  expect(edit).toHaveBeenCalledExactlyOnceWith(1, {
    title: "Book the MOT",
    description: "",
    ...both,
  });
  expect(screen.queryByLabelText("Do")).toBeNull();

  open("Book the MOT");
  expect(field("Do").value).toBe(both.do_at);
  expect(field("Due").value).toBe(both.due_at);
});

test("the × beside a date clears only that date", async () => {
  await show("inbox", [task(1, "Book MOT", both), task(2, "Call the bank")]);
  const edit = vi
    .spyOn(tasksApi, "edit")
    .mockResolvedValue(task(1, "Book MOT", { due_at: both.due_at }));

  open("Book MOT");
  expect(screen.getByRole("button", { name: "Clear Due date" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Clear Do date" }));
  expect(field("Do").value).toBe("");
  expect(screen.queryByRole("button", { name: "Clear Do date" })).toBeNull();
  await pressIn("Title", "Enter");

  expect(edit).toHaveBeenCalledExactlyOnceWith(1, {
    title: "Book MOT",
    description: "",
    do_at: null,
  });
});

test("a date that isn't set has no ×", async () => {
  await show("inbox", [task(1, "Book MOT")]);
  open("Book MOT");
  expect(screen.queryByRole("button", { name: /^Clear/ })).toBeNull();
});

test("a half-typed date is ignored", async () => {
  await show("inbox", [task(1, "Book MOT", both)]);
  const edit = vi.spyOn(tasksApi, "edit").mockResolvedValue(task(1, "Book it", both));

  open("Book MOT");
  // While a date is incomplete the browser gives it no value and flags it.
  Object.defineProperty(field("Do"), "validity", { value: { badInput: true } });
  fireEvent.change(field("Do"), { target: { value: "" } });
  fireEvent.change(field("Title"), { target: { value: "Book it" } });
  await pressIn("Title", "Enter");

  expect(edit).toHaveBeenCalledExactlyOnceWith(1, { title: "Book it", description: "" });
});

test("a half-typed date on its own saves nothing", async () => {
  await show("inbox", [task(1, "Book MOT", both)]);
  const edit = vi.spyOn(tasksApi, "edit");
  open("Book MOT");
  Object.defineProperty(field("Due"), "validity", { value: { badInput: true } });
  fireEvent.change(field("Due"), { target: { value: "" } });
  await pressIn("Due", "Escape");
  expect(edit).not.toHaveBeenCalled();
  expect(screen.queryByLabelText("Due")).toBeNull();
});

// every kind of note, on open tasks
const noted = (list: Task["list"]) => [
  task(1, "Do later", { list, do_at: "2027-03-05" }),
  task(2, "Do now", { list, do_at: "2027-03-01", dates: dates({ do_arrived: true }) }),
  task(3, "Due later", { list, due_at: "2027-03-09", dates: dates({ due_in_days: 8 }) }),
  task(4, "Due soon", {
    list,
    due_at: "2027-03-02",
    dates: dates({ due_in_days: 1, due_warning: true }),
  }),
  task(5, "Due already", {
    list,
    due_at: "2027-02-27",
    dates: dates({ due_in_days: -2, due_warning: true }),
  }),
];

test.each(["next", "someday"] as const)("open tasks in %s show their dates", async (id) => {
  await show(id, noted(id));
  const note = (text: string) => screen.getByText(text);
  const flagged = (text: string) => note(text).querySelector("svg") !== null;

  expect(note("Fri 5 Mar").className).toContain("text-note");
  expect(note("Today").className).toContain("text-today");
  expect(note("Due Tue 9 Mar").className).toContain("text-note");
  expect(note("Due tomorrow").className).toContain("text-warning");
  expect(note("2 days overdue").className).toContain("text-overdue");

  expect(flagged("Fri 5 Mar")).toBe(false);
  expect(flagged("Today")).toBe(false);
  expect(flagged("Due Tue 9 Mar")).toBe(true);
  expect(flagged("Due tomorrow")).toBe(true);
  expect(flagged("2 days overdue")).toBe(true);
});

test.each([
  ["completed", "done"],
  ["dropped", "dropped"],
] as const)("in %s a task shows only a plain Due date", async (id, status) => {
  await show(id, [task(1, "Pay rent", { status, do_at: "2027-02-20", due_at: "2027-02-26" })]);
  const due = screen.getByText("Due Fri 26 Feb");
  expect(due.className).toContain("text-note");
  expect(due.querySelector("svg")).toBeNull();
  expect(screen.queryByText(/overdue/)).toBeNull();
  expect(screen.queryByText(/20 Feb|^Today$/)).toBeNull();
});

// Today and Upcoming

const day2 = "2027-03-02";
const day3 = "2027-03-03";

// soon is a task due on day, 1 or 2 days away, so it's in Today and Upcoming.
function soon(id: number, title: string, day: string, extra: Partial<Task> = {}): Task {
  return task(id, title, {
    due_at: day,
    dates: dates({
      due_in_days: day === day2 ? 1 : 2,
      due_warning: true,
      in_today: true,
      upcoming_on: day,
    }),
    ...extra,
  });
}

// layout is the view as text: each day heading, then its tasks' titles.
function layout() {
  return [...document.querySelectorAll("main h2, main li")].map((el) => {
    if (el.tagName === "H2") return `# ${el.textContent}`;
    return el.querySelector("input") ? "editor" : el.querySelector("p")?.textContent;
  });
}

function rowOf(title: string): HTMLElement {
  const row = screen.getByText(title).closest("li");
  if (!row) throw new Error(`no row for ${title}`);
  return row;
}

function selectedTitle() {
  return document.querySelector("main li[aria-selected=true] p")?.textContent;
}

async function press(key: string) {
  await act(async () => {
    fireEvent.keyDown(window, { key });
  });
}

test("Today shows Due notes but not Do dates; Upcoming shows both", async () => {
  const tasks = [
    soon(1, "Do today", day2, {
      do_at: "2027-03-01",
      dates: dates({ do_arrived: true, due_in_days: 1, due_warning: true, in_today: true }),
    }),
    soon(2, "Do Friday", day2, { do_at: "2027-03-05" }),
  ];
  await show("today", tasks);
  expect(screen.getAllByText("Due tomorrow")).toHaveLength(2);
  expect(within(screen.getByRole("main")).queryByText("Fri 5 Mar")).toBeNull();
  expect(rowOf("Do today").textContent).not.toContain("Today");
  cleanup();

  await show("upcoming", [tasks[1]]);
  expect(within(rowOf("Do Friday")).getByText("Due tomorrow")).toBeTruthy();
  expect(within(rowOf("Do Friday")).getByText("Fri 5 Mar")).toBeTruthy();
});

test.each(["today", "upcoming"] as const)("tasks in %s show their list", async (id) => {
  await show(id, [
    soon(1, "a", day2),
    soon(2, "b", day2, { list: "next" }),
    soon(3, "c", day2, { list: "waiting" }),
  ]);
  expect(within(rowOf("a")).getByText("Inbox")).toBeTruthy();
  expect(within(rowOf("b")).getByText("Next Actions")).toBeTruthy();
  expect(within(rowOf("c")).getByText("Waiting")).toBeTruthy();
});

test("Upcoming groups tasks under day headings", async () => {
  const later = "2028-01-05";
  await show("upcoming", [
    soon(1, "a", day2),
    soon(2, "b", day2),
    soon(3, "c", day3),
    task(4, "d", { do_at: later, dates: dates({ upcoming_on: later }) }),
  ]);
  expect(layout()).toEqual(["# Tomorrow", "a", "b", "# Wed 3 Mar", "c", "# Wed 5 Jan 2028", "d"]);
  expect(
    within(screen.getByRole("list", { name: "Tomorrow" })).getAllByRole("listitem"),
  ).toHaveLength(2);

  fireEvent.click(screen.getByText("b"));
  await press("j");
  expect(selectedTitle()).toBe("c");
});

const headingsFor = {
  today: ["a", "b", "c"],
  upcoming: ["# Tomorrow", "a", "b", "# Wed 3 Mar", "c"],
};

function threeSoon(extra: Partial<Task> = {}) {
  return [soon(1, "a", day2), soon(2, "b", day2, extra), soon(3, "c", day3)];
}

async function swipeRight(row: HTMLElement) {
  const p = { pointerType: "touch", pointerId: 1, clientY: 10 };
  await act(async () => {
    fireEvent.pointerDown(row, { ...p, clientX: 10 });
    fireEvent.pointerMove(row, { ...p, clientX: 60 });
    fireEvent.pointerMove(row, { ...p, clientX: 120 });
    fireEvent.pointerUp(row, { ...p, clientX: 120 });
  });
}

const closings: [string, "complete" | "drop", () => Promise<void>][] = [
  ["the c key", "complete", () => pressOn("b", "c")],
  [
    "the checkbox",
    "complete",
    () =>
      act(async () => {
        fireEvent.click(screen.getByRole("checkbox", { name: "Complete “b”" }));
      }),
  ],
  ["a swipe", "complete", () => swipeRight(rowOf("b"))],
  ["the d key", "drop", () => pressOn("b", "d")],
  [
    "the mobile Drop button",
    "drop",
    async () => {
      open("b");
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Drop" }));
      });
    },
  ],
];

async function pressOn(title: string, key: string) {
  fireEvent.click(screen.getByText(title));
  await press(key);
}

describe.each(["today", "upcoming"] as const)("in %s", (id) => {
  test.each(closings)("%s closes a task, which stays until reload", async (_, action, close) => {
    const [, before] = threeSoon();
    const after = task(2, "b", {
      due_at: day2,
      status: action === "complete" ? "done" : "dropped",
      dates: dates({ closed_on: "2027-03-01" }),
    });
    await show(id, threeSoon());
    vi.spyOn(tasksApi, action).mockResolvedValue(after);
    vi.spyOn(tasksApi, "revert").mockResolvedValue(before);

    await close();
    expect(layout()).toEqual(headingsFor[id]);
    expect(screen.getByText("b").className).toContain(
      action === "complete" ? "line-through" : "text-muted",
    );

    await press("u");
    expect(layout()).toEqual(headingsFor[id]);
    expect(screen.getByText("b").className).not.toMatch(/line-through|text-muted/);
    expect(view).toHaveBeenCalledTimes(1);
  });

  test("w keeps a task and shows its new list; s takes it out; u brings it back", async () => {
    const moved = (list: List) =>
      list === "someday"
        ? soon(2, "b", day2, { list, dates: dates({ due_in_days: 1, due_warning: true }) })
        : soon(2, "b", day2, { list });
    await show(id, threeSoon());
    vi.spyOn(tasksApi, "move").mockImplementation((_, list) => Promise.resolve(moved(list)));
    const revert = vi.spyOn(tasksApi, "revert").mockResolvedValue(moved("waiting"));

    await pressOn("b", "w");
    expect(layout()).toEqual(headingsFor[id]);
    expect(within(rowOf("b")).getByText("Waiting")).toBeTruthy();

    await press("s");
    expect(layout()).toEqual(headingsFor[id].filter((l) => l !== "b"));
    expect(selectedTitle()).toBe("c");

    view.mockResolvedValue(viewData(threeSoon({ list: "waiting" })));
    await press("u");
    expect(revert).toHaveBeenCalledExactlyOnceWith(
      2,
      stateOf(moved("someday")),
      stateOf(moved("waiting")),
    );
    expect(layout()).toEqual(headingsFor[id]);
    expect(selectedTitle()).toBe("b");
  });

  test("t alone does nothing", async () => {
    await show(id, threeSoon());
    const spies = (["move", "complete", "drop", "reopen", "edit"] as const).map((m) =>
      vi.spyOn(tasksApi, m),
    );
    await pressOn("b", "t");
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    expect(selectedTitle()).toBe("b");
  });
});

// Moving after a date change, and capture

const later = "2027-03-08";

function editReturns(saved: Task) {
  return vi.spyOn(tasksApi, "edit").mockResolvedValue(saved);
}

// setDate opens a selected task, changes one date and saves with Enter.
async function setDate(title: string, label: "Do" | "Due", value: string) {
  fireEvent.click(screen.getByText(title));
  open(title);
  fireEvent.change(field(label), { target: { value } });
  await pressIn(label, "Enter");
}

test("saving a new date moves the task and refreshes the view", async () => {
  const a = task(1, "a", { list: "next" });
  const b = task(2, "b", { list: "next" });
  const c = task(3, "c", { list: "next" });
  await show("next", [a, b, c]);
  vi.spyOn(tasksApi, "complete").mockResolvedValue({ ...c, status: "done" });
  await pressOn("c", "c");
  expect(layout()).toEqual(["a", "b", "c"]);

  const dated = { ...a, do_at: later };
  editReturns(dated);
  view.mockResolvedValue(viewData([b, dated]));
  await setDate("a", "Do", later);

  expect(layout()).toEqual(["b", "a"]);
  expect(selectedTitle()).toBe("a");
});

test("nothing reloads for a new title, a done task, or a date in Completed", async () => {
  const done = { status: "done", dates: dates({ closed_on: "2027-03-01" }) } as const;
  await show("next", [task(1, "a", { list: "next" }), task(2, "b", { list: "next", ...done })]);

  editReturns(task(1, "a2", { list: "next" }));
  open("a");
  fireEvent.change(field("Title"), { target: { value: "a2" } });
  await pressIn("Title", "Enter");
  expect(layout()).toEqual(["a2", "b"]);

  editReturns(task(2, "b", { list: "next", due_at: later, ...done }));
  await setDate("b", "Due", later);
  expect(screen.getByText("Due Mon 8 Mar")).toBeTruthy();
  expect(view).toHaveBeenCalledTimes(1);
  cleanup();

  await show("completed", [task(2, "b", done)]);
  await setDate("b", "Due", later);
  expect(view).toHaveBeenCalledTimes(2);
});

test.each([
  ["today", "Due", later, "b", ["a", "c"], "c"],
  ["today", "Due", later, "c", ["a", "b"], "b"],
  ["upcoming", "Due", "", "b", ["# Tomorrow", "a", "# Wed 3 Mar", "c"], "c"],
  ["upcoming", "Due", "", "c", ["# Tomorrow", "a", "b"], "b"],
] as const)(
  "in %s, a new %s date of “%s” takes %s out and selects a neighbour",
  async (id, label, value, title, want, selected) => {
    await show(id, threeSoon());
    const n = title === "b" ? 2 : 3;
    editReturns(task(n, title, { due_at: value || null }));
    view.mockResolvedValue(viewData(threeSoon().filter((t) => t.id !== n)));
    await setDate(title, label, value);
    expect(layout()).toEqual(want);
    expect(selectedTitle()).toBe(selected);
  },
);

test.each([
  ["still in Today", day3, true],
  ["no longer in Today", later, false],
])("on mobile, Waiting after a date change saves both: %s", async (_, due, stays) => {
  await show("today", threeSoon());
  const saved = stays ? soon(2, "b", due) : task(2, "b", { due_at: due });
  const moved: Task = { ...saved, list: "waiting" };
  const edit = editReturns(saved);
  const move = vi.spyOn(tasksApi, "move").mockResolvedValue(moved);
  const revert = vi.spyOn(tasksApi, "revert").mockResolvedValue(saved);
  view.mockResolvedValue(viewData(stays ? [soon(1, "a", day2), saved] : [soon(1, "a", day2)]));

  open("b");
  fireEvent.change(field("Due"), { target: { value: due } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Waiting" }));
  });

  expect(edit).toHaveBeenCalledExactlyOnceWith(2, { title: "b", description: "", due_at: due });
  expect(move).toHaveBeenCalledExactlyOnceWith(2, "waiting");
  expect(layout()).toEqual(stays ? ["a", "b"] : ["a"]);
  if (stays) expect(within(rowOf("b")).getByText("Waiting")).toBeTruthy();

  // Undo goes back to the task as it was saved, not as it was before the edit.
  await press("u");
  expect(revert).toHaveBeenCalledExactlyOnceWith(2, stateOf(moved), stateOf(saved));
});

test("clicking another task saves the date and keeps the other task selected", async () => {
  await show("today", threeSoon());
  const edit = editReturns(soon(1, "a", day3));
  view.mockResolvedValue(viewData([soon(2, "b", day2), soon(1, "a", day3), soon(3, "c", day3)]));

  fireEvent.click(screen.getByText("a"));
  open("a");
  fireEvent.change(field("Due"), { target: { value: day3 } });
  await act(async () => {
    fireEvent.blur(field("Due"), { relatedTarget: null });
    fireEvent.click(screen.getByText("c"));
  });

  expect(edit).toHaveBeenCalledTimes(1);
  expect(layout()).toEqual(["b", "a", "c"]);
  expect(selectedTitle()).toBe("c");
});

test("opening another task while a date is saving leaves it open", async () => {
  await show("today", threeSoon());
  let finish: (t: Task) => void = () => undefined;
  vi.spyOn(tasksApi, "edit").mockReturnValue(new Promise((resolve) => (finish = resolve)));
  open("a");
  fireEvent.change(field("Due"), { target: { value: day3 } });
  fireEvent.blur(field("Due"), { relatedTarget: null });
  open("b");
  await act(async () => {
    finish(soon(1, "a", day3));
    await Promise.resolve();
  });
  expect(field("Title").value).toBe("b");
});

test("a saved date still shows if the view can't reload", async () => {
  await show("next", [task(1, "a", { list: "next" })]);
  editReturns(task(1, "a", { list: "next", do_at: later }));
  view.mockRejectedValue(new Error("network down"));
  await setDate("a", "Do", later);
  expect(screen.getByRole("alert").textContent).toBe("Network down.");
  expect(screen.getByText("Mon 8 Mar")).toBeTruthy();
  expect(screen.queryByLabelText("Do")).toBeNull();
});

test("a captured task goes above tasks with a future Do date", async () => {
  await show("inbox", [
    task(1, "arrived", { do_at: "2027-03-01", dates: dates({ do_arrived: true }) }),
    task(2, "undated"),
    task(3, "future", { do_at: later }),
  ]);
  vi.spyOn(tasksApi, "create").mockResolvedValue(task(4, "captured"));
  await press("q");
  const dialog = screen.getByRole("dialog", { name: "New task" });
  await act(async () => {
    fireEvent.submit(dialog);
  });
  expect(layout()).toEqual(["arrived", "undated", "captured", "future"]);
  expect(selectedTitle()).toBe("captured");
});

// Completed and Dropped

const closedViews = [
  ["completed", "done"],
  ["dropped", "dropped"],
] as const;

function closed(id: number, title: string, status: "done" | "dropped", day: string) {
  // The time is late in the evening in UTC, so a browser that used it in place
  // of the server's day would get some of the headings wrong.
  const at = `${day}T23:30:00.000000Z`;
  return task(id, title, {
    status,
    completed_at: status === "done" ? at : null,
    dropped_at: status === "dropped" ? at : null,
    dates: dates({ closed_on: day }),
  });
}

describe.each(["Pacific/Honolulu", "Pacific/Auckland"])("with the browser in %s", (timezone) => {
  beforeEach(() => vi.stubEnv("TZ", timezone));
  afterEach(() => vi.unstubAllEnvs());

  test.each(closedViews)("%s groups tasks by day", async (id, status) => {
    await show(id, [
      closed(5, "a", status, "2027-03-01"),
      closed(4, "b", status, "2027-03-01"),
      closed(3, "c", status, "2027-02-28"),
      closed(2, "d", status, "2027-02-26"),
      closed(1, "e", status, "2026-01-05"),
    ]);
    expect(layout()).toEqual([
      "# Today",
      "a",
      "b",
      "# Yesterday",
      "c",
      "# Fri 26 Feb",
      "d",
      "# Mon 5 Jan 2026",
      "e",
    ]);
  });
});

test.each(closedViews)("a task reopened in %s stays under its heading", async (id, status) => {
  await show(id, [
    closed(3, "a", status, "2027-03-01"),
    closed(2, "b", status, "2027-02-28"),
    closed(1, "c", status, "2027-02-28"),
  ]);
  vi.spyOn(tasksApi, "reopen").mockResolvedValue(task(2, "b"));
  await pressOn("b", "o");
  expect(layout()).toEqual(["# Today", "a", "# Yesterday", "b", "c"]);
  expect(screen.getByText("b").className).not.toMatch(/line-through|text-muted/);
});

// A new day

async function comeBack(event: "focus" | "visibilitychange") {
  await act(async () => {
    if (event === "focus") fireEvent.focus(window);
    else fireEvent(document, new Event("visibilitychange"));
    await Promise.resolve();
  });
}

describe.each(["focus", "visibilitychange"] as const)("coming back to the tab (%s)", (event) => {
  test("on the same day changes nothing", async () => {
    await show("today", threeSoon());
    const [, b] = threeSoon();
    vi.spyOn(tasksApi, "complete").mockResolvedValue({ ...b, status: "done" });
    await pressOn("b", "c");
    view.mockResolvedValue(viewData(threeSoon().filter((t) => t.id !== 2)));

    await comeBack(event);

    expect(layout()).toEqual(["a", "b", "c"]);
    expect(screen.getByText("b").className).toContain("line-through");
  });

  test("on a new day shows that day", async () => {
    await show("upcoming", threeSoon());
    expect(layout()).toEqual(["# Tomorrow", "a", "b", "# Wed 3 Mar", "c"]);
    view.mockResolvedValue(viewData([soon(3, "c", day3)], day2));

    await comeBack(event);

    expect(layout()).toEqual(["# Tomorrow", "c"]);
  });

  test("on a new day waits for an open editor", async () => {
    await show("today", threeSoon());
    open("a");
    fireEvent.change(field("Title"), { target: { value: "a, edited" } });
    const edited = soon(1, "a, edited", day2);
    view.mockResolvedValue(viewData([edited], day2));

    await comeBack(event);
    expect(field("Title").value).toBe("a, edited");
    expect(layout()).toEqual(["editor", "b", "c"]);

    const edit = editReturns(edited);
    await pressIn("Title", "Enter");
    expect(edit).toHaveBeenCalledExactlyOnceWith(1, { title: "a, edited", description: "" });
    expect(layout()).toEqual(["a, edited"]);
  });
});

test("coming back with no connection leaves the view as it is", async () => {
  await show("today", threeSoon());
  view.mockRejectedValue(new Error("network down"));
  await comeBack("focus");
  expect(layout()).toEqual(["a", "b", "c"]);
  expect(screen.queryByRole("alert")).toBeNull();
});

// Reloads that overlap with something else

// held makes the next view request wait until it's finished by hand.
function held() {
  let finish: (tasks: Task[], today?: string) => Promise<void> = () => Promise.resolve();
  view.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = (tasks, today) =>
        act(async () => {
          resolve(viewData(tasks, today));
          await Promise.resolve();
        });
    }),
  );
  return (tasks: Task[], today?: string) => finish(tasks, today);
}

test("a new day that fails to load is tried again on the next visit", async () => {
  await show("today", threeSoon());
  view.mockResolvedValueOnce(viewData([], day2)).mockRejectedValueOnce(new Error("network down"));
  await comeBack("focus");
  expect(layout()).toEqual(["a", "b", "c"]);

  view.mockResolvedValue(viewData([soon(3, "c", day3)], day2));
  await comeBack("focus");
  expect(layout()).toEqual(["c"]);
});

test("a new day that arrives after opening an editor waits for it", async () => {
  await show("today", threeSoon());
  view.mockResolvedValueOnce(viewData([], day2));
  const finish = held();
  await comeBack("focus");
  open("b");
  fireEvent.change(field("Title"), { target: { value: "b, typing" } });
  view.mockResolvedValue(viewData([soon(3, "c", day3)], day2));

  await finish([soon(3, "c", day3)], day2);
  expect(field("Title").value).toBe("b, typing");

  editReturns(soon(2, "b, typing", day2));
  await pressIn("Title", "Enter");
  expect(layout()).toEqual(["c"]);
});

test("saving a date doesn't reload under another open editor", async () => {
  await show("today", threeSoon());
  editReturns(soon(1, "a", day3));
  const finish = held();
  await setDate("a", "Due", day3);
  open("b");
  fireEvent.change(field("Title"), { target: { value: "b, typing" } });
  view.mockResolvedValue(viewData([soon(1, "a", day3)]));

  await finish([soon(1, "a", day3)]);
  expect(field("Title").value).toBe("b, typing");

  editReturns(soon(2, "b, typing", day2));
  await pressIn("Title", "Enter");
  expect(layout()).toEqual(["a"]);
});

test("a reload that's older than a change is fetched again", async () => {
  await show("today", threeSoon());
  const [a, b, c] = threeSoon();
  const done: Task = { ...b, status: "done" };
  editReturns(a);
  vi.spyOn(tasksApi, "complete").mockResolvedValue(done);
  const finish = held();
  await setDate("a", "Do", "2027-03-01");
  await act(async () => {
    fireEvent.click(screen.getByRole("checkbox", { name: "Complete “b”" }));
  });
  view.mockResolvedValue(viewData([a, c]));

  await finish([a, b, c]); // read before b was completed
  expect(layout()).toEqual(["a", "c"]);
});

test("clearing a date from the keyboard keeps focus in the editor", async () => {
  await show("inbox", [task(1, "Book MOT", both)]);
  open("Book MOT");
  const clear = screen.getByRole("button", { name: "Clear Do date" });
  act(() => clear.focus());
  fireEvent.click(clear);
  expect(document.activeElement).toBe(field("Do"));
});

test("a task reopened after its date changed moves to its new place", async () => {
  await show("upcoming", threeSoon());
  const done = task(2, "b", { due_at: day2, status: "done" });
  vi.spyOn(tasksApi, "complete").mockResolvedValue(done);
  await pressOn("b", "c");
  editReturns({ ...done, due_at: later });
  await setDate("b", "Due", later);
  expect(layout()).toEqual(["# Tomorrow", "a", "b", "# Wed 3 Mar", "c"]);

  const reopened = task(2, "b", { due_at: later, dates: dates({ upcoming_on: later }) });
  vi.spyOn(tasksApi, "reopen").mockResolvedValue(reopened);
  view.mockResolvedValue(viewData([soon(1, "a", day2), soon(3, "c", day3), reopened]));
  await press("o");
  expect(layout()).toEqual(["# Tomorrow", "a", "# Wed 3 Mar", "c", "# Mon 8 Mar", "b"]);
  expect(selectedTitle()).toBe("b");
});
