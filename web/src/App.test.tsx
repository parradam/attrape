import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { act } from "react";
import { tasksApi } from "./api/tasks";
import { task, viewData } from "./test/task";
import App from "./App";

beforeEach(() => {
  vi.spyOn(tasksApi, "view").mockImplementation((view) =>
    Promise.resolve(viewData([task(1, `A task in ${view}`)])),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function renderAt(path: string) {
  window.history.replaceState(null, "", path);
  render(<App />);
  await screen.findByText(/^A task in/);
}

function heading() {
  return screen.getByRole("heading", { level: 1 }).textContent;
}

const views = [
  ["/inbox", "inbox", "Inbox"],
  ["/today", "today", "Today"],
  ["/upcoming", "upcoming", "Upcoming"],
  ["/next", "next", "Next Actions"],
  ["/waiting", "waiting", "Waiting"],
  ["/someday", "someday", "Someday"],
  ["/completed", "completed", "Completed"],
  ["/dropped", "dropped", "Dropped"],
] as const;

test.each(views)("%s shows the %s view", async (path, view, title) => {
  await renderAt(path);
  expect(tasksApi.view).toHaveBeenCalledWith(view);
  expect(heading()).toContain(title);
  expect(document.title).toBe(`${title} · Attrape`);
  expect(screen.getByText(`A task in ${view}`)).toBeTruthy();
});

test.each(["/", "/tomorrow", "/inbox/extra"])("%s goes to the Inbox", async (path) => {
  const before = window.history.length;
  await renderAt(path);
  expect(window.location.pathname).toBe("/inbox");
  expect(window.history.length).toBe(before);
  expect(heading()).toContain("Inbox");
});

test("the sidebar reaches every view and marks the current one", async () => {
  await renderAt("/inbox");
  const sidebar = screen.getByRole("navigation", { name: "Views" });
  const links = within(sidebar).getAllByRole("link");
  expect(links.map((a) => a.textContent)).toEqual(views.map(([, , title]) => title));
  expect(links.map((a) => a.getAttribute("href"))).toEqual(views.map(([path]) => path));
  expect(within(sidebar).getByRole("link", { current: "page" }).textContent).toBe("Inbox");
});

test("clicking a sidebar link changes view and URL", async () => {
  await renderAt("/inbox");
  const sidebar = screen.getByRole("navigation", { name: "Views" });
  await act(async () => {
    fireEvent.click(within(sidebar).getByRole("link", { name: "Waiting" }));
  });
  expect(window.location.pathname).toBe("/waiting");
  expect(heading()).toContain("Waiting");
  expect(await screen.findByText("A task in waiting")).toBeTruthy();
});

test("a modified click on a link is left to the browser", async () => {
  await renderAt("/inbox");
  const sidebar = screen.getByRole("navigation", { name: "Views" });
  fireEvent.click(within(sidebar).getByRole("link", { name: "Waiting" }), { metaKey: true });
  expect(window.location.pathname).toBe("/inbox");
});

test("the back button returns to the previous view", async () => {
  await renderAt("/inbox");
  const sidebar = screen.getByRole("navigation", { name: "Views" });
  await act(async () => {
    fireEvent.click(within(sidebar).getByRole("link", { name: "Someday" }));
  });
  await act(async () => {
    window.history.back();
    await new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
  });
  expect(heading()).toContain("Inbox");
});

test("the mobile menu reaches every view", async () => {
  await renderAt("/inbox");
  const toggle = screen.getByRole("button", { name: "Inbox, choose a view" });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");

  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  const menu = screen.getByRole("navigation", { name: "Choose a view" });
  expect(
    within(menu)
      .getAllByRole("link")
      .map((a) => a.textContent),
  ).toEqual(views.map(([, , title]) => title));

  await act(async () => {
    fireEvent.click(within(menu).getByRole("link", { name: "Dropped" }));
  });
  expect(window.location.pathname).toBe("/dropped");
  expect(screen.queryByRole("navigation", { name: "Choose a view" })).toBeNull();
});

test("the sidebar and the mobile menu have one gap, before Completed", async () => {
  await renderAt("/inbox");
  fireEvent.click(screen.getByRole("button", { name: "Inbox, choose a view" }));
  for (const name of ["Views", "Choose a view"]) {
    const items = within(screen.getByRole("navigation", { name })).getAllByRole("listitem");
    const spaced = items.filter((li) => li.className.includes("mt-4"));
    expect(spaced.map((li) => li.textContent)).toEqual(["Completed"]);
  }
});

test("Escape closes the mobile menu", async () => {
  await renderAt("/inbox");
  fireEvent.click(screen.getByRole("button", { name: "Inbox, choose a view" }));
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByRole("navigation", { name: "Choose a view" })).toBeNull();
});

async function selectAndPress(title: string, key: string) {
  fireEvent.click(await screen.findByText(title));
  await act(async () => {
    fireEvent.keyDown(window, { key });
  });
}

function changeView(name: string) {
  const sidebar = screen.getByRole("navigation", { name: "Views" });
  return act(async () => {
    fireEvent.click(within(sidebar).getByRole("link", { name }));
  });
}

test("u undoes a change made in another view, staying in the current one", async () => {
  vi.mocked(tasksApi.view).mockImplementation((view) =>
    Promise.resolve(viewData([task(view === "inbox" ? 1 : 2, `A task in ${view}`)])),
  );
  vi.spyOn(tasksApi, "move").mockResolvedValue(task(1, "A task in inbox", { list: "next" }));
  const revert = vi
    .spyOn(tasksApi, "revert")
    .mockResolvedValue(task(1, "A task in inbox", { list: "inbox" }));
  await renderAt("/inbox");
  await selectAndPress("A task in inbox", "n");
  await changeView("Waiting");
  await screen.findByText("A task in waiting");

  await act(async () => {
    fireEvent.keyDown(window, { key: "u" });
  });

  expect(revert).toHaveBeenCalledWith(
    1,
    expect.objectContaining({ list: "next" }),
    expect.objectContaining({ list: "inbox" }),
  );
  expect(window.location.pathname).toBe("/waiting");
  expect(
    within(screen.getByRole("list", { name: "Waiting" }))
      .getAllByRole("listitem")
      .map((li) => li.textContent),
  ).toEqual(["A task in waiting"]);
  expect(screen.getByRole("status").firstChild?.textContent).toBe("Undone: moved to Next Actions");
});

test("history is gone after a reload", async () => {
  vi.spyOn(tasksApi, "move").mockResolvedValue(task(1, "A task in inbox", { list: "next" }));
  const revert = vi.spyOn(tasksApi, "revert");
  await renderAt("/inbox");
  await selectAndPress("A task in inbox", "n");

  cleanup();
  await renderAt("/inbox");
  await act(async () => {
    fireEvent.keyDown(window, { key: "u" });
  });

  expect(revert).not.toHaveBeenCalled();
  expect(screen.getByRole("status").firstChild?.textContent).toBe("Nothing to undo");
});

test.each(views)("g then the view's key goes to %s", async (path, view) => {
  await renderAt(path === "/inbox" ? "/dropped" : "/inbox");
  const key = {
    inbox: "i",
    today: "t",
    upcoming: "u",
    next: "n",
    waiting: "w",
    someday: "s",
    completed: "c",
    dropped: "d",
  }[view];

  await act(async () => {
    fireEvent.keyDown(window, { key: "g" });
    fireEvent.keyDown(window, { key });
  });

  expect(window.location.pathname).toBe(path);
  expect(await screen.findByText(`A task in ${view}`)).toBeTruthy();
});

function overlay() {
  return screen.queryByRole("dialog", { name: "Keyboard shortcuts" });
}

function key(k: string) {
  return act(async () => {
    fireEvent.keyDown(window, { key: k });
  });
}

test("? opens the shortcut overlay, and Escape or ? closes it", async () => {
  await renderAt("/inbox");
  await key("?");
  expect(overlay()).not.toBeNull();
  await key("Escape");
  expect(overlay()).toBeNull();

  await key("?");
  expect(overlay()).not.toBeNull();
  await key("?");
  expect(overlay()).toBeNull();
});

test("the sidebar's Keyboard shortcuts link opens the overlay, and clicking outside closes it", async () => {
  await renderAt("/inbox");
  const sidebar = screen.getByRole("navigation", { name: "Views" });
  fireEvent.click(within(sidebar).getByRole("button", { name: "Keyboard shortcuts" }));
  expect(overlay()).not.toBeNull();

  fireEvent.mouseDown(screen.getByTestId("shortcuts-backdrop"));
  expect(overlay()).toBeNull();
});

test("while the overlay is open, other shortcuts do nothing", async () => {
  const move = vi.spyOn(tasksApi, "move");
  const revert = vi.spyOn(tasksApi, "revert");
  await renderAt("/inbox");
  await key("?");

  for (const k of ["j", "n", "u", "g", "i"]) await key(k);

  expect(
    screen.queryAllByRole("listitem").some((li) => li.getAttribute("aria-selected") === "true"),
  ).toBe(false);
  expect(move).not.toHaveBeenCalled();
  expect(revert).not.toHaveBeenCalled();
  expect(screen.queryByRole("status")).toBeNull();
  expect(window.location.pathname).toBe("/inbox");
  expect(overlay()).not.toBeNull();
});

test.each([
  ["/completed", "completed", "done"],
  ["/dropped", "dropped", "dropped"],
] as const)(
  "in %s, undoing a reopen brings back a task that had left the list",
  async (path, view, status) => {
    const gone = task(1, `A task in ${view}`, {
      status,
      completed_at: status === "done" ? "2026-10-24T10:00:00.000000Z" : null,
    });
    let listed = [gone];
    vi.mocked(tasksApi.view).mockImplementation((v) =>
      Promise.resolve(viewData(v === view ? listed : [task(2, `A task in ${v}`)])),
    );
    vi.spyOn(tasksApi, "reopen").mockResolvedValue({ ...gone, status: "open", completed_at: null });
    vi.spyOn(tasksApi, "revert").mockResolvedValue(gone);
    await renderAt(path);
    await selectAndPress(`A task in ${view}`, "o");

    listed = [];
    await changeView("Inbox");
    await screen.findByText("A task in inbox");
    await changeView(view === "completed" ? "Completed" : "Dropped");
    expect(screen.queryByText(`A task in ${view}`)).toBeNull();

    listed = [gone];
    await key("u");

    expect(await screen.findByText(`A task in ${view}`)).toBeTruthy();
  },
);

test("undoing a change to a task that isn't in Today leaves Today as it is", async () => {
  const inInbox = task(1, "No dates");
  const inWaiting = task(1, "No dates", { list: "waiting" });
  vi.mocked(tasksApi.view).mockImplementation((v) =>
    Promise.resolve(viewData(v === "inbox" ? [inInbox] : [task(2, `A task in ${v}`)])),
  );
  vi.spyOn(tasksApi, "move").mockResolvedValue(inWaiting);
  const revert = vi.spyOn(tasksApi, "revert").mockResolvedValue(inInbox);
  window.history.replaceState(null, "", "/inbox");
  render(<App />);
  await selectAndPress("No dates", "w");
  await changeView("Today");
  await screen.findByText("A task in today");
  const loads = vi.mocked(tasksApi.view).mock.calls.length;

  await act(async () => {
    fireEvent.keyDown(window, { key: "u" });
  });

  expect(revert).toHaveBeenCalledTimes(1);
  expect(vi.mocked(tasksApi.view).mock.calls.length).toBe(loads);
  expect(screen.getByText("A task in today")).toBeTruthy();
  expect(screen.queryByText("No dates")).toBeNull();
});
