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
  return [...document.querySelectorAll("main h2, main li")].map((el) =>
    el.tagName === "H2" ? `# ${el.textContent}` : (el.querySelector("p")?.textContent ?? "editor"),
  );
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
