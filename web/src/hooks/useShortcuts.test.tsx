import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { useShortcuts } from "./useShortcuts";

afterEach(cleanup);

function Harness({ onQ }: { onQ: () => void }) {
  useShortcuts({ q: onQ });
  return (
    <div>
      <input aria-label="field" />
      <textarea aria-label="notes" />
    </div>
  );
}

test("runs the handler for its key", () => {
  const onQ = vi.fn();
  render(<Harness onQ={onQ} />);
  fireEvent.keyDown(window, { key: "q" });
  expect(onQ).toHaveBeenCalledTimes(1);
});

test("ignores other keys and modifiers", () => {
  const onQ = vi.fn();
  render(<Harness onQ={onQ} />);
  fireEvent.keyDown(window, { key: "w" });
  fireEvent.keyDown(window, { key: "q", metaKey: true });
  fireEvent.keyDown(window, { key: "q", ctrlKey: true });
  expect(onQ).not.toHaveBeenCalled();
});

test("ignores keys typed into fields", () => {
  const onQ = vi.fn();
  const { getByLabelText } = render(<Harness onQ={onQ} />);
  fireEvent.keyDown(getByLabelText("field"), { key: "q" });
  fireEvent.keyDown(getByLabelText("notes"), { key: "q" });
  expect(onQ).not.toHaveBeenCalled();
});

function SequenceHarness({ onGN, onN }: { onGN: () => void; onN: () => void }) {
  const { prefix } = useShortcuts({ "g n": onGN, n: onN });
  return <p>{prefix ?? "none"}</p>;
}

test("a two-key sequence runs its handler, and not the second key's", () => {
  const onGN = vi.fn();
  const onN = vi.fn();
  const { getByText } = render(<SequenceHarness onGN={onGN} onN={onN} />);
  fireEvent.keyDown(window, { key: "g" });
  expect(getByText("g")).toBeTruthy();
  fireEvent.keyDown(window, { key: "n" });
  expect(onGN).toHaveBeenCalledTimes(1);
  expect(onN).not.toHaveBeenCalled();
  expect(getByText("none")).toBeTruthy();
});

test("a sequence ends after 1.5 seconds, then keys are ignored for 0.25 seconds", () => {
  vi.useFakeTimers();
  try {
    const onGN = vi.fn();
    const onN = vi.fn();
    const { getByText } = render(<SequenceHarness onGN={onGN} onN={onN} />);
    fireEvent.keyDown(window, { key: "g" });
    act(() => {
      vi.advanceTimersByTime(1499);
    });
    expect(getByText("g")).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(getByText("none")).toBeTruthy();

    fireEvent.keyDown(window, { key: "n" });
    act(() => {
      vi.advanceTimersByTime(249);
    });
    fireEvent.keyDown(window, { key: "n" });
    expect(onN).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    fireEvent.keyDown(window, { key: "n" });
    expect(onN).toHaveBeenCalledTimes(1);
    expect(onGN).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});

test("a finished sequence has no cool-off", () => {
  const onGN = vi.fn();
  const onN = vi.fn();
  render(<SequenceHarness onGN={onGN} onN={onN} />);
  fireEvent.keyDown(window, { key: "g" });
  fireEvent.keyDown(window, { key: "n" });
  fireEvent.keyDown(window, { key: "n" });
  expect(onGN).toHaveBeenCalledTimes(1);
  expect(onN).toHaveBeenCalledTimes(1);
});

test("shortcuts do nothing when disabled", () => {
  const onQ = vi.fn();
  function Disabled() {
    useShortcuts({ q: onQ }, { enabled: false });
    return null;
  }
  render(<Disabled />);
  fireEvent.keyDown(window, { key: "q" });
  expect(onQ).not.toHaveBeenCalled();
});
