import { expect, test } from "vitest";
import { task } from "../../test/task";
import { describeChange, describeRedo, describeUndo } from "./describe";

const done = { status: "done" as const, completed_at: "2026-10-24T10:00:00.000000Z" };

test.each([
  ["move", task(1, "a"), task(1, "a", { list: "waiting" }), "Moved to Waiting"],
  ["move to Next Actions", task(1, "a"), task(1, "a", { list: "next" }), "Moved to Next Actions"],
  ["complete", task(1, "a"), task(1, "a", done), "Completed"],
  ["drop", task(1, "a"), task(1, "a", { status: "dropped" }), "Dropped"],
  ["reopen", task(1, "a", done), task(1, "a"), "Reopened"],
  ["restore", task(1, "a", { status: "dropped" }), task(1, "a"), "Restored"],
])("%s", (_, before, after, want) => {
  const label = describeChange(before, after);
  expect(label).toBe(want);
  expect(describeUndo(want)).toBe(`Undone: ${want.charAt(0).toLowerCase()}${want.slice(1)}`);
  expect(describeRedo(want)).toBe(`Redone: ${want.charAt(0).toLowerCase()}${want.slice(1)}`);
});

test("wording for undo and redo of a move", () => {
  expect(describeUndo("Moved to Waiting")).toBe("Undone: moved to Waiting");
  expect(describeRedo("Completed")).toBe("Redone: completed");
});

test("a change that changed nothing has no wording", () => {
  expect(describeChange(task(1, "a"), task(1, "a", { title: "b" }))).toBeNull();
});
