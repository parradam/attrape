import { useEffect, useEffectEvent } from "react";
import { views } from "../views/views";

type Props = { onClose: () => void };

type Group = { title: string; rows: { keys: string[]; action: string }[] };

// groups lists every shortcut. The go-to and move keys come from views.ts, so
// they can't drift from the keys ViewPage uses.
const groups: Group[] = [
  {
    title: "Go to",
    rows: views.map((v) => ({ keys: ["g", v.key], action: v.title })),
  },
  {
    title: "Move",
    rows: views.flatMap((v) => (v.list ? [{ keys: [v.key], action: `Move to ${v.title}` }] : [])),
  },
  {
    title: "Complete and drop",
    rows: [
      { keys: ["c"], action: "Complete" },
      { keys: ["d"], action: "Drop" },
      { keys: ["o"], action: "Reopen or restore" },
    ],
  },
  {
    title: "Select and edit",
    rows: [
      { keys: ["j", "↓"], action: "Next task" },
      { keys: ["k", "↑"], action: "Previous task" },
      { keys: ["Enter"], action: "Edit" },
      { keys: ["Escape"], action: "Deselect" },
    ],
  },
  {
    title: "Undo and redo",
    rows: [
      { keys: ["u"], action: "Undo" },
      { keys: ["r"], action: "Redo" },
    ],
  },
  {
    title: "Capture",
    rows: [
      { keys: ["q"], action: "New task in the Inbox" },
      { keys: ["?"], action: "Show these shortcuts" },
    ],
  },
];

function groupId(group: Group): string {
  return `shortcuts-${group.title.toLowerCase().replaceAll(" ", "-")}`;
}

// ShortcutsOverlay lists every keyboard shortcut. Escape, ? or a click
// outside closes it. While it's open, App turns the page's shortcuts off.
export function ShortcutsOverlay({ onClose }: Props) {
  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape" || e.key === "?") {
      e.preventDefault();
      onClose();
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div
      data-testid="shortcuts-backdrop"
      className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/20 px-4 py-[10vh]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        className="w-full max-w-xl rounded-card bg-surface p-6 shadow-card"
      >
        <h2 id="shortcuts-title" className="mb-4 text-lg font-semibold">
          Keyboard shortcuts
        </h2>
        <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {groups.map((group) => (
            <section key={group.title} aria-labelledby={groupId(group)}>
              <h3
                id={groupId(group)}
                className="mb-1.5 text-xs font-medium tracking-wide text-muted uppercase"
              >
                {group.title}
              </h3>
              <table className="w-full text-sm">
                <tbody>
                  {group.rows.map((row) => (
                    <tr key={row.action}>
                      <td className="w-20 py-0.5 whitespace-nowrap">
                        {row.keys.map((k) => (
                          <kbd
                            key={k}
                            className="mr-1 inline-block min-w-5.5 rounded-sm border border-line bg-sidebar px-1.5 text-center font-sans text-xs"
                          >
                            {k}
                          </kbd>
                        ))}
                      </td>
                      <td className="py-0.5">{row.action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
