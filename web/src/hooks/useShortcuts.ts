import { useEffect, useEffectEvent, useRef, useState } from "react";

export type Shortcuts = Partial<Record<string, (e: KeyboardEvent) => void>>;

// SEQUENCE_MS is how long the first key of a sequence such as "g n" waits for
// the second. If none comes, keys are ignored for COOL_OFF_MS more, so a
// second key pressed just too late, such as the d in "g d", doesn't act on
// its own and drop a task.
const SEQUENCE_MS = 1500;
const COOL_OFF_MS = 250;

// isTyping reports whether a key press belongs to a text field.
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

// useShortcuts calls the handler for e.key on keydown anywhere in the page.
// Keys are ignored while typing in a field, with a modifier held, or when
// enabled is false.
//
// A shortcut can also be two keys, such as "g n". After the first key, the
// next one only finishes the sequence: if it isn't part of one, or nothing
// follows within 1.5 seconds, nothing happens, and keys are ignored for a
// further 0.25 seconds. prefix is the first key while it's waiting, so the page
// can show a hint.
export function useShortcuts(
  shortcuts: Shortcuts,
  { enabled = true }: { enabled?: boolean } = {},
): { prefix: string | null } {
  // pending holds the first key of a sequence for the key handler, which can
  // run twice before a render; prefix shows it.
  const pending = useRef<string | null>(null);
  const [prefix, setPrefix] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // coolingOff is true for a moment after a sequence times out.
  const coolingOff = useRef(false);

  function startSequence(key: string) {
    pending.current = key;
    setPrefix(key);
    timer.current = setTimeout(timeOut, SEQUENCE_MS);
  }

  function timeOut() {
    endSequence();
    coolingOff.current = true;
    timer.current = setTimeout(() => (coolingOff.current = false), COOL_OFF_MS);
  }

  function endSequence() {
    clearTimeout(timer.current);
    pending.current = null;
    setPrefix(null);
  }

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (!enabled || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (isTyping(e.target) || coolingOff.current) return;
    const first = pending.current;
    if (first !== null) {
      e.preventDefault();
      endSequence();
      shortcuts[`${first} ${e.key}`]?.(e);
      return;
    }
    if (Object.keys(shortcuts).some((k) => k.startsWith(`${e.key} `))) {
      e.preventDefault();
      startSequence(e.key);
      return;
    }
    const handler = shortcuts[e.key];
    if (handler) {
      e.preventDefault();
      handler(e);
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      clearTimeout(timer.current);
    };
  }, []);

  return { prefix: enabled ? prefix : null };
}
