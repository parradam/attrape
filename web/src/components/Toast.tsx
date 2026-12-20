import { useEffect, useEffectEvent } from "react";

type Props = {
  message: string;
  onDone: () => void;
  // durationMs is how long the toast shows: 2 seconds unless set.
  durationMs?: number;
  // action adds a button, such as Undo, after the message.
  action?: { label: string; onClick: () => void };
  // hidden hides the toast without stopping its timer, e.g. while a hint
  // shows in its place.
  hidden?: boolean;
};

// Toast shows a short message that disappears on its own. Give it a new key
// to show the same message again from the start.
export function Toast({ message, onDone, durationMs = 2000, action, hidden }: Props) {
  const done = useEffectEvent(onDone);

  useEffect(() => {
    const timer = setTimeout(done, durationMs);
    return () => clearTimeout(timer);
  }, [durationMs]);

  return (
    <div
      role="status"
      hidden={hidden}
      className={`${hidden ? "hidden" : "flex"} fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 z-20 -translate-x-1/2 items-center gap-3 rounded-full bg-ink px-4 py-2 text-sm whitespace-nowrap text-white shadow-card md:bottom-8`}
    >
      <span>{message}</span>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="-my-1 rounded-full px-2 py-1 font-semibold text-accent-soft hover:bg-white/10"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
