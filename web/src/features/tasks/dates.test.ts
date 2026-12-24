import { afterEach, describe, expect, test, vi } from "vitest";
import { dates, task } from "../../test/task";
import { dayHeading, doNote, dueNote, formatDay } from "./dates";

const today = "2027-03-01"; // a Monday

afterEach(() => vi.unstubAllEnvs());

// The wording must not depend on the browser's timezone. Honolulu is 10 hours
// behind UTC and Auckland 12 or 13 ahead.
describe.each([
  ["Pacific/Honolulu", 600],
  ["Pacific/Auckland", -780],
])("with the browser in %s", (timezone, offset) => {
  test("the timezone is set", () => {
    vi.stubEnv("TZ", timezone);
    expect(new Date("2027-03-01T00:00:00Z").getTimezoneOffset()).toBe(offset);
  });

  test.each([
    ["2027-03-05", "Fri 5 Mar"],
    ["2027-01-01", "Fri 1 Jan"],
    ["2027-12-31", "Fri 31 Dec"],
    ["2028-01-05", "Wed 5 Jan 2028"],
    ["2026-12-31", "Thu 31 Dec 2026"],
  ])("%s is %s", (day, want) => {
    vi.stubEnv("TZ", timezone);
    expect(formatDay(day, today)).toBe(want);
  });

  test.each([
    ["2027-03-01", "Today"],
    ["2027-03-02", "Tomorrow"],
    ["2027-02-28", "Yesterday"],
    ["2027-03-03", "Wed 3 Mar"],
    ["2027-02-26", "Fri 26 Feb"],
    ["2028-01-05", "Wed 5 Jan 2028"],
    ["2026-01-05", "Mon 5 Jan 2026"],
  ])("the heading for %s is %s", (day, want) => {
    vi.stubEnv("TZ", timezone);
    expect(dayHeading(day, today)).toBe(want);
  });

  test.each([
    [false, "2027-03-05", "Fri 5 Mar"],
    [false, "2028-01-05", "Wed 5 Jan 2028"],
    [true, "2027-03-01", "Today"],
    [true, "2027-02-20", "Today"],
  ])("a Do date with arrived = %s on %s shows %s", (arrived, day, want) => {
    vi.stubEnv("TZ", timezone);
    const t = task(1, "a", { do_at: day, dates: dates({ do_arrived: arrived }) });
    expect(doNote(t, today)).toEqual({ text: want, arrived });
  });

  test.each([
    ["2027-03-09", 8, false, "Due Tue 9 Mar", "plain"],
    ["2028-01-05", 310, false, "Due Wed 5 Jan 2028", "plain"],
    ["2027-03-04", 3, true, "Due in 3 days", "warning"],
    ["2027-03-03", 2, true, "Due in 2 days", "warning"],
    ["2027-03-02", 1, true, "Due tomorrow", "warning"],
    ["2027-03-01", 0, true, "Due today", "warning"],
    ["2027-02-28", -1, true, "1 day overdue", "overdue"],
    ["2027-02-27", -2, true, "2 days overdue", "overdue"],
  ])("a Due date of %s shows the right note", (day, days, warning, text, tone) => {
    vi.stubEnv("TZ", timezone);
    const t = task(1, "a", {
      due_at: day,
      dates: dates({ due_in_days: days, due_warning: warning }),
    });
    expect(dueNote(t, today)).toEqual({ text, tone });
  });
});

test("a task with no dates has no notes", () => {
  expect(doNote(task(1, "a"), today)).toBeNull();
  expect(dueNote(task(1, "a"), today)).toBeNull();
});

test.each(["done", "dropped"] as const)("a %s task shows only its plain Due date", (status) => {
  const t = task(1, "a", { status, do_at: "2027-02-20", due_at: "2027-02-26" });
  expect(doNote(t, today)).toBeNull();
  expect(dueNote(t, today)).toEqual({ text: "Due Fri 26 Feb", tone: "closed" });
});

test("tomorrow and yesterday can be in another year", () => {
  expect(dayHeading("2028-01-01", "2027-12-31")).toBe("Tomorrow");
  expect(dayHeading("2027-12-31", "2028-01-01")).toBe("Yesterday");
});
