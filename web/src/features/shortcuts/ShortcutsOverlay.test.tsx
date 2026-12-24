import { afterEach, expect, test } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { views } from "../views/views";
import { ShortcutsOverlay } from "./ShortcutsOverlay";

afterEach(cleanup);

function rows(group: string) {
  return within(screen.getByRole("region", { name: group }))
    .getAllByRole("row")
    .map((row) => row.textContent);
}

test("lists every shortcut in six groups", () => {
  render(<ShortcutsOverlay onClose={() => undefined} />);
  const dialog = screen.getByRole("dialog", { name: "Keyboard shortcuts" });

  expect(
    within(dialog)
      .getAllByRole("heading")
      .map((h) => h.textContent),
  ).toEqual([
    "Keyboard shortcuts",
    "Go to",
    "Move",
    "Complete and drop",
    "Select and edit",
    "Undo and redo",
    "Capture",
  ]);
  expect(rows("Go to")).toEqual(views.map((v) => `g${v.key}${v.title}`));
  expect(rows("Go to")).toContain("gtToday");
  expect(rows("Go to")).toContain("guUpcoming");
  expect(rows("Move").join()).not.toMatch(/Today|Upcoming/);
  expect(rows("Move")).toEqual(
    views.filter((v) => v.list).map((v) => `${v.key}Move to ${v.title}`),
  );
  expect(rows("Complete and drop")).toEqual(["cComplete", "dDrop", "oReopen or restore"]);
  expect(rows("Select and edit")).toEqual([
    "j↓Next task",
    "k↑Previous task",
    "EnterEdit",
    "EscapeDeselect",
  ]);
  expect(rows("Undo and redo")).toEqual(["uUndo", "rRedo"]);
  expect(rows("Capture")).toEqual(["qNew task in the Inbox", "?Show these shortcuts"]);
});
