import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { tasksApi, type Task } from "../../api/tasks";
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
  await screen.findByRole("list");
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
