import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { ApiError } from "../../api/client";
import { stateOf, tasksApi, type Task, type TaskState } from "../../api/tasks";
import { task } from "../../test/task";
import { useUndoHistory } from "./useUndoHistory";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

let revert: ReturnType<typeof vi.fn<(id: number, from: TaskState, to: TaskState) => Promise<Task>>>;
beforeEach(() => {
  revert = vi.fn((id: number, _from: TaskState, to: TaskState) =>
    Promise.resolve(task(id, "t", to)),
  );
  vi.spyOn(tasksApi, "revert").mockImplementation(revert);
});

const a0 = task(1, "a");
const a1 = task(1, "a", { list: "waiting", updated_at: "2026-10-24T10:00:00.000000Z" });
const b0 = task(2, "b");
const b1 = task(2, "b", { status: "dropped", updated_at: "2026-10-24T11:00:00.000000Z" });
const c0 = task(3, "c");
const c1 = task(3, "c", {
  status: "done",
  completed_at: "2026-10-24T12:00:00.000000Z",
  updated_at: "2026-10-24T12:00:00.000000Z",
});

function setup() {
  const { result } = renderHook(() => useUndoHistory());
  return result;
}

test("record returns the toast wording, or null for a change that did nothing", () => {
  const h = setup();
  expect(h.current.record(a0, a1)).toBe("Moved to Waiting");
  expect(h.current.record(b0, b0)).toBeNull();
});

test("undo and redo step back and forward through changes", async () => {
  const h = setup();
  h.current.record(a0, a1);
  h.current.record(b0, b1);
  h.current.record(c0, c1);

  expect(await act(() => h.current.undo())).toEqual({
    task: task(3, "t", stateOf(c0)),
    message: "Undone: completed",
  });
  expect(revert).toHaveBeenLastCalledWith(3, stateOf(c1), stateOf(c0));

  await act(() => h.current.undo());
  expect(revert).toHaveBeenLastCalledWith(2, stateOf(b1), stateOf(b0));

  expect(await act(() => h.current.redo())).toMatchObject({ message: "Redone: dropped" });
  expect(revert).toHaveBeenLastCalledWith(2, stateOf(b0), stateOf(b1));

  await act(() => h.current.undo());
  await act(() => h.current.undo());
  expect(revert).toHaveBeenLastCalledWith(1, stateOf(a1), stateOf(a0));
  expect(await act(() => h.current.undo())).toEqual({ message: "Nothing to undo" });
});

test("a new change after an undo leaves nothing to redo", async () => {
  const h = setup();
  h.current.record(a0, a1);
  await act(() => h.current.undo());
  h.current.record(b0, b1);
  expect(await act(() => h.current.redo())).toEqual({ message: "Nothing to redo" });
});

test("nothing to undo or redo at first", async () => {
  const h = setup();
  expect(await act(() => h.current.undo())).toEqual({ message: "Nothing to undo" });
  expect(await act(() => h.current.redo())).toEqual({ message: "Nothing to redo" });
  expect(revert).not.toHaveBeenCalled();
});

test("a refused undo drops that step and says so", async () => {
  const h = setup();
  h.current.record(a0, a1);
  h.current.record(b0, b1);
  revert.mockRejectedValueOnce(new ApiError("the task has changed", 409));

  expect(await act(() => h.current.undo())).toEqual({
    message: "Can't undo: the task has changed",
  });
  await act(() => h.current.undo());
  expect(revert).toHaveBeenLastCalledWith(1, stateOf(a1), stateOf(a0));
  expect(await act(() => h.current.redo())).toMatchObject({ message: "Redone: moved to Waiting" });
  expect(await act(() => h.current.redo())).toEqual({ message: "Nothing to redo" });
});

test("a failed undo keeps the step so it can be tried again", async () => {
  const h = setup();
  h.current.record(a0, a1);
  revert.mockRejectedValueOnce(new Error("network down"));

  await expect(act(() => h.current.undo())).rejects.toThrow("network down");
  await act(() => h.current.undo());
  expect(revert).toHaveBeenCalledTimes(2);
  expect(revert).toHaveBeenLastCalledWith(1, stateOf(a1), stateOf(a0));
});

test("undo and redo do nothing while a revert is waiting for the server", async () => {
  const h = setup();
  h.current.record(a0, a1);
  h.current.record(b0, b1);
  let finish: (t: Task) => void = () => undefined;
  revert.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));

  let first: Promise<unknown> = Promise.resolve();
  act(() => {
    first = h.current.undo();
  });
  expect(await h.current.undo()).toBeNull();
  expect(await h.current.redo()).toBeNull();
  finish(b0);
  await act(() => first);
  expect(revert).toHaveBeenCalledTimes(1);
});

test("a change recorded while an undo is waiting is kept, and clears redo", async () => {
  const h = setup();
  h.current.record(a0, a1);
  let finish: (t: Task) => void = () => undefined;
  revert.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));

  let first: Promise<unknown> = Promise.resolve();
  act(() => {
    first = h.current.undo();
  });
  h.current.record(b0, b1);
  finish(a0);
  await act(() => first);

  await act(() => h.current.undo());
  expect(revert).toHaveBeenLastCalledWith(2, stateOf(b1), stateOf(b0));
});

test("undoing a drop or a restore sends the exact dropped time", async () => {
  const droppedAt = "2026-10-24T11:00:00.000000Z";
  const open = task(2, "b", { dropped_at: null });
  const dropped = task(2, "b", { status: "dropped", dropped_at: droppedAt });
  const h = setup();

  h.current.record(open, dropped);
  await act(() => h.current.undo());
  let [, from, to] = revert.mock.lastCall ?? [];
  expect(from).toMatchObject({ status: "dropped", dropped_at: droppedAt });
  expect(to).toMatchObject({ status: "open", dropped_at: null });

  h.current.record(dropped, open);
  await act(() => h.current.undo());
  [, from, to] = revert.mock.lastCall ?? [];
  expect(from).toMatchObject({ status: "open", dropped_at: null });
  expect(to).toMatchObject({ status: "dropped", dropped_at: droppedAt });
});
